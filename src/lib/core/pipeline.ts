import { randomBytes } from "crypto";
import { admin } from "@/lib/supabase/admin";
import { crawlSite } from "@/lib/adapters/crawler";
import { llmJson } from "@/lib/adapters/llm";
import { Printify } from "@/lib/adapters/printify";
import { prepareLogo, wordmarkPng, recolor } from "@/lib/adapters/artwork";
import { readSecret } from "@/lib/crypto";
import { logUsage, PRICES, campaignSpend } from "@/lib/usage";
import { unitPrice, tiersFor } from "@/lib/core/quote";
import type { Agency } from "@/lib/session";
import { lookByKey, isDarkColor, colorOf, type Look, type Placement } from "@/lib/catalog";

export type Brand = {
  fit: boolean;
  reason: string;
  franchise: boolean;
  vibe: string;
  audience: string;
  logo_is_single_color: boolean;
  logo_is_dark: boolean;
  hook: string; // one specific, true detail to open the email with
};

async function load(prospectId: string, agencyId: string) {
  const db = admin();
  const { data: p } = await db
    .from("prospects")
    .select("*, business:businesses(*), campaign:campaigns(*)")
    .eq("id", prospectId)
    .eq("agency_id", agencyId)
    .single();
  if (!p) throw new Error("Prospect not found");
  return p;
}

/** Runs the next step for one prospect. Call repeatedly until stage is "drafted". */
export async function advance(agency: Agency, prospectId: string) {
  const db = admin();
  const p = await load(prospectId, agency.id);
  const biz = p.business;
  const spent = await campaignSpend(agency.id, p.campaign_id);
  if (spent >= Number(p.campaign.spend_cap_usd)) throw new Error(`Campaign spend cap of $${p.campaign.spend_cap_usd} reached`);

  try {
    switch (p.stage) {
      case "found": {
        const site = biz.website ? await crawlSite(biz.website) : null;
        await db.from("businesses").update({
          email: site?.emails[0] ?? null,
          email_source: site?.emails[0] ? "website" : null,
          instagram: site?.instagram ?? null,
          logo_url: site?.logoCandidates[0] ?? null,
          site_text: site?.text ?? null,
        }).eq("id", biz.id);
        // keep every candidate for the design step
        await db.from("prospects").update({ stage: "enriched", brand: { logo_candidates: site?.logoCandidates ?? [] }, error: null }).eq("id", prospectId);
        return "enriched";
      }

      case "enriched": {
        const brand = await llmJson<Brand>(
          "You qualify local businesses for a custom merch agency and describe their brand. Answer with the answer tool.",
          `Business: ${biz.name}
Category: ${(biz.types ?? []).join(", ")}
Google rating: ${biz.rating} from ${biz.review_count} reviews
Address: ${biz.address}
Website text: ${(biz.site_text ?? "").slice(0, 2500)}

Return JSON with keys:
fit (boolean: an independent, active business whose customers or staff would plausibly wear its merch),
reason (one short sentence),
franchise (boolean),
vibe (3-6 words on their look and personality),
audience (who their customers are, under 12 words),
logo_is_single_color (boolean guess from the site),
logo_is_dark (boolean guess),
hook (one specific, true and flattering detail from the website text to open an email with, under 20 words; empty string if nothing specific).`,
          {
            type: "object",
            properties: {
              fit: { type: "boolean" }, reason: { type: "string" }, franchise: { type: "boolean" },
              vibe: { type: "string" }, audience: { type: "string" },
              logo_is_single_color: { type: "boolean" }, logo_is_dark: { type: "boolean" }, hook: { type: "string" },
            },
            required: ["fit", "reason", "franchise", "vibe", "audience", "logo_is_single_color", "logo_is_dark", "hook"],
          },
        );
        await logUsage(agency.id, "anthropic", "brand_analysis", PRICES.llm_call, prospectId);
        const merged = { ...(p.brand ?? {}), ...brand };
        const skip = !brand.fit || brand.franchise;
        await db.from("prospects").update({
          brand: merged, stage: skip ? "skipped" : "analyzed", qualified: !skip,
          skip_reason: skip ? (brand.franchise ? "Franchise" : brand.reason) : null,
        }).eq("id", prospectId);
        return skip ? "skipped" : "analyzed";
      }

      case "analyzed": {
        await makeDesigns(agency, p);
        await db.from("prospects").update({ stage: "designed" }).eq("id", prospectId);
        return "designed";
      }

      case "designed": {
        await draftOutreach(agency, p);
        await db.from("prospects").update({ stage: "drafted" }).eq("id", prospectId);
        return "drafted";
      }

      default:
        return p.stage as string;
    }
  } catch (e) {
    await db.from("prospects").update({ error: (e as Error).message.slice(0, 500) }).eq("id", prospectId);
    throw e;
  }
}

async function fetchBuffer(url: string) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 MerchOSBot" } });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function makeDesigns(agency: Agency, p: any) {
  const db = admin();
  const token = await readSecret(agency.id, "printify_token");
  if (!token || !agency.printify_shop_id) throw new Error("Connect Printify in Settings first");
  const pf = new Printify(token);
  const brand = p.brand ?? {};

  // 1. The real logo if one prints cleanly, otherwise a clean wordmark of the name.
  let logo: { png: Buffer; width: number; height: number } | null = null;
  for (const url of (brand.logo_candidates ?? []).slice(0, 4)) {
    const buf = await fetchBuffer(url);
    if (!buf) continue;
    try { logo = await prepareLogo(buf); } catch { logo = null; }
    if (logo) break;
  }
  const usesLogo = !!logo;

  const { data: templates } = await db
    .from("product_templates")
    .select("*")
    .eq("agency_id", agency.id)
    .in("id", p.campaign.template_ids?.length ? p.campaign.template_ids : ["00000000-0000-0000-0000-000000000000"]);
  const list = templates?.length ? templates : (await db.from("product_templates").select("*").eq("agency_id", agency.id).eq("active", true).limit(3)).data ?? [];
  if (!list.length) throw new Error("Add at least one product template in Settings");

  const margin = Number(p.campaign.margin ?? agency.default_margin);
  const wide = logo ? logo.width / logo.height >= 1.8 : true; // a wordmark of the name is always wide
  await db.from("designs").delete().eq("prospect_id", p.id); // a retried step starts clean

  // 2. Two versions of the art: light ink for dark garments, dark ink for light ones.
  const inks: Record<"light" | "dark", { assetId: string; printifyId: string } | undefined> = { light: undefined, dark: undefined };
  const art = async (ink: "light" | "dark") => {
    if (inks[ink]) return inks[ink]!;
    const hex = ink === "light" ? "#F4F1EA" : "#141414";
    let png: Buffer;
    if (logo) {
      // Recolor single-color logos; multicolor logos keep their real colors.
      png = brand.logo_is_single_color ? await recolor(logo.png, hex) : logo.png;
    } else {
      png = await wordmarkPng(p.business.name, hex);
    }
    const path = `${agency.id}/${p.id}/${usesLogo ? "logo" : "wordmark"}-${ink}.png`;
    await db.storage.from("assets").upload(path, png, { contentType: "image/png", upsert: true });
    const up = await pf.uploadImage(`${p.business.name}-${ink}.png`.replace(/[^\w.-]+/g, "-"), png.toString("base64"));
    const { data: asset } = await db.from("assets").insert({
      agency_id: agency.id, prospect_id: p.id, kind: usesLogo ? "logo" : "wordmark", storage_path: path, printify_image_id: up.id,
    }).select("id").single();
    inks[ink] = { assetId: asset!.id, printifyId: up.id };
    return inks[ink]!;
  };

  const variantCache = new Map<string, Map<number, string>>();
  for (const t of list) {
    // Which garment colors are dark, from Printify's variant names ("Black / L").
    const key = `${t.blueprint_id}:${t.print_provider_id}`;
    if (!variantCache.has(key)) {
      const vs = await pf.variants(t.blueprint_id, t.print_provider_id);
      variantCache.set(key, new Map(vs.map((v) => [v.id, v.title])));
    }
    const titles = variantCache.get(key)!;
    const ids: number[] = t.variant_ids.filter((id: number) => titles.has(id));
    const darkIds = ids.filter((id) => isDarkColor(colorOf(titles.get(id)!)));
    const lightIds = ids.filter((id) => !darkIds.includes(id));

    // 3. Pick up to two looks that suit this logo: chest always works; big prints need a wide mark.
    const looks = (t.looks?.length ? t.looks : ["left_chest"])
      .map((k: string) => lookByKey(k))
      .filter((l: Look | undefined): l is Look => !!l && (!l.wideLogoOnly || wide))
      .sort((a: Look, b: Look) => (wide ? 0 : a.placements.length - b.placements.length))
      .slice(0, 2);

    for (const look of looks as Look[]) {
      const printAreas = [];
      for (const [group, ink] of [[darkIds, "light"], [lightIds, "dark"]] as const) {
        if (!group.length) continue;
        const a = await art(ink);
        printAreas.push({
          variant_ids: group,
          placeholders: look.placements.map((pl: Placement) => ({ position: pl.position, images: [{ id: a.printifyId, x: pl.x, y: pl.y, scale: pl.scale, angle: 0 }] })),
        });
      }
      if (!printAreas.length) continue;
      const product = await pf.createProduct(agency.printify_shop_id, {
        title: `${p.business.name} — ${t.label}, ${look.label} (concept)`,
        description: `Concept by ${agency.name}. Not for sale.`,
        blueprintId: t.blueprint_id,
        providerId: t.print_provider_id,
        variantIds: ids,
        priceCents: 9999,
        printAreas,
      });
      const full = product.images?.length ? product : await pf.product(agency.printify_shop_id, product.id);
      const enabled = full.variants.filter((v) => v.is_enabled);
      const cost = Math.min(...enabled.map((v) => v.cost)) / 100;
      // Lead with a dark-garment mockup when there is one, then other angles.
      const firstDark = darkIds[0];
      const mockups = [...full.images]
        .sort((a, b) => Number(b.variant_ids.includes(firstDark)) - Number(a.variant_ids.includes(firstDark)) || Number(b.is_default) - Number(a.is_default))
        .slice(0, 4).map((i) => i.src);

      await db.from("designs").insert({
        agency_id: agency.id, prospect_id: p.id, template_id: t.id, look: look.key,
        asset_id: (inks.light ?? inks.dark)!.assetId,
        printify_product_id: full.id, mockup_urls: mockups,
        variants: enabled.map((v) => ({ id: v.id, title: v.title, cost_cents: v.cost })),
        unit_cost: cost, unit_price: unitPrice(cost, Number(agency.shipping_per_unit), margin),
        uses_their_logo: usesLogo,
      });
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function draftOutreach(agency: Agency, p: any) {
  const db = admin();
  const { data: designs } = await db.from("designs").select("*, template:product_templates(label)").eq("prospect_id", p.id);
  const token = randomBytes(18).toString("base64url");
  await db.from("proposals").upsert({
    agency_id: agency.id, prospect_id: p.id, token, qty_tiers: tiersFor(agency.min_order_qty),
  }, { onConflict: "prospect_id", ignoreDuplicates: true });
  const { data: prop } = await db.from("proposals").select("token").eq("prospect_id", p.id).single();

  const items = (designs ?? []).map((d) => `${d.template.label} at about $${Number(d.unit_price).toFixed(0)} each`).join("; ");
  const draft = await llmJson<{ subject: string; body: string }>(
    "You write short, warm cold emails for a small custom merch studio. Plain language, no hype, no exclamation marks in the subject, under 110 words in the body. Never invent facts about the business. Answer with the answer tool.",
    `From: ${agency.sender_name ?? ""} at ${agency.name}
To: the owner of ${p.business.name} (${p.brand?.vibe ?? ""}; customers: ${p.brand?.audience ?? ""})
Specific detail to open with (may be empty): ${p.brand?.hook ?? ""}
We already made merch concepts with ${designs?.[0]?.uses_their_logo === false ? "their name" : "their logo"}: ${items}.
Minimum order ${agency.min_order_qty} pieces; we handle printing and shipping.
The body must mention the link placeholder {{PROPOSAL_LINK}} once, on its own line, and end with a one-line question. Do not include a signature.
Answer with the subject line and the email body.`,
    { type: "object", properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["subject", "body"] },
  );
  await logUsage(agency.id, "anthropic", "email_draft", PRICES.llm_call, p.id);
  const link = `${process.env.NEXT_PUBLIC_APP_URL}/p/${prop!.token}`;
  await db.from("outreach_messages").insert({
    agency_id: agency.id, prospect_id: p.id, to_email: p.business.email,
    subject: draft.subject, body: draft.body.replace("{{PROPOSAL_LINK}}", link),
  });
}

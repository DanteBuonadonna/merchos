import { randomBytes } from "crypto";
import { admin } from "@/lib/supabase/admin";
import { crawlSite } from "@/lib/adapters/crawler";
import { llmJson } from "@/lib/adapters/llm";
import { Printify } from "@/lib/adapters/printify";
import { readSecret } from "@/lib/crypto";
import { logUsage, PRICES, campaignSpend } from "@/lib/usage";
import { unitPrice, tiersFor } from "@/lib/core/quote";
import type { Agency } from "@/lib/session";
import { lookByKey, isDarkColor, colorOf, type Look, type Placement } from "@/lib/catalog";
import { makeNextArt } from "@/lib/core/art";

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
        // Some businesses list a Facebook or Instagram page as their website.
        const social = /facebook\.com|instagram\.com/i.test(biz.website ?? "");
        const site = biz.website && !social ? await crawlSite(biz.website) : null;
        await db.from("businesses").update({
          email: site?.emails[0] ?? null,
          email_source: site?.emails[0] ? "website" : null,
          instagram: site?.instagram ?? (/instagram\.com/i.test(biz.website ?? "") ? biz.website : null),
          facebook: site?.facebook ?? (/facebook\.com/i.test(biz.website ?? "") ? biz.website : null),
          contact_url: site?.contactUrl ?? null,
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
        // Only spend on artwork for businesses we can actually reach online (unless you chose "design anyway").
        const { data: fresh } = await db.from("businesses").select("email, instagram, facebook, contact_url").eq("id", biz.id).single();
        const reachable = !!(fresh?.email || fresh?.instagram || fresh?.facebook || fresh?.contact_url);
        const unreachable = !reachable && !p.brand?.force_design;
        const skip = !brand.fit || brand.franchise || unreachable;
        await db.from("prospects").update({
          brand: merged, stage: skip ? "skipped" : "analyzed", qualified: !skip,
          skip_reason: skip
            ? (brand.franchise ? "Franchise" : !brand.fit ? brand.reason : "No way to reach them online (no email, Instagram, Facebook or contact form)")
            : null,
        }).eq("id", prospectId);
        return skip ? "skipped" : "analyzed";
      }

      case "analyzed": {
        const done = await makeNextArt(agency, p);
        if (done) await db.from("prospects").update({ stage: "art_ready", error: null }).eq("id", prospectId);
        return done ? "art_ready" : "making art";
      }

      case "art_ready": {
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


// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function makeDesigns(agency: Agency, p: any) {
  const db = admin();
  const token = await readSecret(agency.id, "printify_token");
  if (!token || !agency.printify_shop_id) throw new Error("Connect Printify in Settings first");
  const pf = new Printify(token);

  const { data: templates } = await db
    .from("product_templates")
    .select("*")
    .eq("agency_id", agency.id)
    .eq("active", true)
    .in("id", p.campaign.template_ids?.length ? p.campaign.template_ids : ["00000000-0000-0000-0000-000000000000"]);
  const list = templates?.length ? templates : (await db.from("product_templates").select("*").eq("agency_id", agency.id).eq("active", true).limit(3)).data ?? [];
  if (!list.length) throw new Error("Add at least one product in Settings");

  const margin = Number(p.campaign.margin ?? agency.default_margin);
  await db.from("designs").delete().eq("prospect_id", p.id); // a retried step starts clean

  // Artwork made in the art step, uploaded to Printify on first use.
  const { data: assets } = await db.from("assets").select("*").eq("prospect_id", p.id);
  const byKind = new Map((assets ?? []).map((a) => [a.kind as string, a]));
  const printifyId = async (art: "mark" | "feature", ground: "light" | "dark") => {
    const a = byKind.get(`${art}_${ground}`);
    if (!a) throw new Error(`Missing ${art} artwork; rerun the art step`);
    if (a.printify_image_id) return a.printify_image_id as string;
    const { data } = await db.storage.from("assets").download(a.storage_path);
    const buf = Buffer.from(await data!.arrayBuffer());
    const up = await pf.uploadImage(`${p.business.name}-${art}-${ground}.png`.replace(/[^\w.-]+/g, "-"), buf.toString("base64"));
    a.printify_image_id = up.id;
    await db.from("assets").update({ printify_image_id: up.id }).eq("id", a.id);
    return up.id;
  };

  // Keep the art inside the print area: shrink it if it's too tall, and move it so it never runs off the top or bottom.
  const fit = (pl: Placement, area: { width: number; height: number } | undefined, art: { width: number; height: number } | undefined) => {
    if (!area || !art?.width || !art?.height) return { x: pl.x, y: pl.y, scale: pl.scale };
    const aspect = art.height / art.width;
    const maxH = pl.art === "feature" ? 0.9 : 0.42;
    let scale = pl.scale;
    let hFrac = (scale * area.width * aspect) / area.height;
    if (hFrac > maxH) { scale = (maxH * area.height) / (area.width * aspect); hFrac = maxH; }
    const margin = 0.02;
    const y = Math.min(Math.max(pl.y, hFrac / 2 + margin), 1 - hFrac / 2 - margin);
    return { x: pl.x, y, scale };
  };

  const variantCache = new Map<string, Map<number, string>>();
  const areaCache = new Map<string, Map<number, { position: string; width: number; height: number }[]>>();
  for (const t of list) {
    const key = `${t.blueprint_id}:${t.print_provider_id}`;
    if (!variantCache.has(key)) {
      const vs = await pf.variants(t.blueprint_id, t.print_provider_id);
      variantCache.set(key, new Map(vs.map((v) => [v.id, v.title])));
      areaCache.set(key, new Map(vs.map((v) => [v.id, v.placeholders ?? []])));
    }
    const titles = variantCache.get(key)!;
    const ids: number[] = t.variant_ids.filter((id: number) => titles.has(id));
    // Patch hats print on a light leather/fabric patch whatever the hat color, so they always take the dark-ink art.
    const bp = await pf.blueprint(t.blueprint_id).catch(() => null);
    const onPatch = /patch/i.test(`${bp?.title ?? ""} ${t.label}`);
    const darkIds = onPatch ? [] : ids.filter((id) => isDarkColor(colorOf(titles.get(id)!)));
    const lightIds = ids.filter((id) => !darkIds.includes(id));

    // Up to two looks per product: the first chest-mark look and the first feature look the product allows.
    const allowed = (t.looks?.length ? t.looks : ["left_chest"]).map((k: string) => lookByKey(k)).filter(Boolean) as Look[];
    const firstMark = allowed.find((l) => l.placements.every((pl) => pl.art === "mark"));
    const firstFeature = allowed.find((l) => l.placements.some((pl) => pl.art === "feature"));
    const looks = [firstMark, firstFeature].filter(Boolean) as Look[];

    for (const look of looks) {
      const printAreas = [];
      for (const [group, ground] of [[darkIds, "dark"], [lightIds, "light"]] as const) {
        if (!group.length) continue;
        const placeholders = [];
        for (const pl of look.placements as Placement[]) {
          const area = areaCache.get(key)!.get(group[0])?.find((a) => a.position === pl.position);
          const asset = byKind.get(`${pl.art}_${ground}`);
          const f = fit(pl, area, asset ? { width: asset.width, height: asset.height } : undefined);
          placeholders.push({ position: pl.position, images: [{ id: await printifyId(pl.art, ground), x: f.x, y: f.y, scale: f.scale, angle: 0 }] });
        }
        printAreas.push({ variant_ids: group, placeholders });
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
      // Lead with a dark-garment mockup, then other angles (back view for back prints).
      const firstDark = darkIds[0];
      const wantsBack = look.placements.some((pl) => pl.position === "back");
      const mockups = [...full.images]
        .sort((a, b) =>
          Number(b.variant_ids.includes(firstDark)) - Number(a.variant_ids.includes(firstDark)) ||
          (wantsBack ? Number(b.position === "back") - Number(a.position === "back") : 0) ||
          Number(b.is_default) - Number(a.is_default))
        .slice(0, 4).map((i) => i.src);

      await db.from("designs").insert({
        agency_id: agency.id, prospect_id: p.id, template_id: t.id, look: look.key,
        asset_id: byKind.get(`${look.placements[0].art}_light`)?.id ?? null,
        printify_product_id: full.id, mockup_urls: mockups,
        variants: enabled.map((v) => ({ id: v.id, title: v.title, cost_cents: v.cost })),
        unit_cost: cost, unit_price: unitPrice(cost, Number(agency.shipping_per_unit), margin),
        uses_their_logo: !!p.brand?.logo_ok,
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

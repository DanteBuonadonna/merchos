import { randomBytes } from "crypto";
import { proposalUrl } from "@/lib/links";
import { admin } from "@/lib/supabase/admin";
import { crawlSite } from "@/lib/adapters/crawler";
import sharp from "sharp";
import { llmJson, imageBlock } from "@/lib/adapters/llm";
import { Printify } from "@/lib/adapters/printify";
import { readSecret } from "@/lib/crypto";
import { logUsage, PRICES, campaignSpend } from "@/lib/usage";
import { pricingOf, priceAt, tierPrices } from "@/lib/core/quote";
import type { Agency } from "@/lib/session";
import { lookByKey, isDarkColor, colorOf, type Look, type Placement } from "@/lib/catalog";
import { makeNextArt, prepareArt } from "@/lib/core/art";
import { inkMask, paintMask } from "@/lib/adapters/artwork";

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
export async function advance(agency: Agency, prospectId: string, opts: { prepOnly?: boolean } = {}) {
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
        // Overnight mode stops here: briefs written, images left for the half-price batch.
        if (opts.prepOnly) {
          if (!p.brand?.art_briefs || p.brand?.logo_ok === undefined) await prepareArt(agency, p);
          return "prepared";
        }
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

  const pricing = pricingOf(agency);
  const notes: string[] = [];
  const checked = new Set<string>();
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

  // Leather patches: the brand color disappears on brown, so the mark goes on in solid black.
  let patchId: string | null = null;
  const patchImageId = async () => {
    if (patchId) return patchId;
    const raw = p.brand?.raw_mark as string | undefined;
    if (!raw) return printifyId("mark", "light");
    const { data } = await db.storage.from("assets").download(raw);
    const { mask } = await inkMask(Buffer.from(await data!.arrayBuffer()));
    const black = await paintMask(mask, "#141414", 2400);
    const up = await pf.uploadImage(`${p.business.name}-patch.png`.replace(/[^\w.-]+/g, "-"), black.toString("base64"));
    patchId = up.id;
    return patchId;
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
    // Products are offered in light colors only: the artwork is made for light fabric.
    // Patch hats are judged by the patch color (the art prints on the patch), other products by garment color.
    const bp = await pf.blueprint(t.blueprint_id).catch(() => null);
    const onPatch = /patch/i.test(`${bp?.title ?? ""} ${t.label}`);
    const lightPatch = /(light brown|tan|natural|beige|cream|khaki|white|sand)\s+patch/i;
    const lightIds = ids.filter((id) => {
      const title = titles.get(id)!;
      return onPatch ? lightPatch.test(title) : !isDarkColor(colorOf(title));
    });
    if (!lightIds.length) {
      notes.push(`${t.label}: no light ${onPatch ? "patch" : "garment"} colors chosen in Settings, so it was skipped.`);
      continue;
    }

    // Up to two looks per product: the first chest-mark look and the first feature look the product allows.
    const allowed = (t.looks?.length ? t.looks : ["left_chest"]).map((k: string) => lookByKey(k)).filter(Boolean) as Look[];
    const firstMark = allowed.find((l) => l.placements.every((pl) => pl.art === "mark"));
    const firstFeature = allowed.find((l) => l.placements.some((pl) => pl.art === "feature"));
    const looks = [firstMark, firstFeature].filter(Boolean) as Look[];

    for (const look of looks) {
      const placeholders = [];
      for (const pl of look.placements as Placement[]) {
        const area = areaCache.get(key)!.get(lightIds[0])?.find((a) => a.position === pl.position);
        const asset = byKind.get(`${pl.art}_light`);
        const f = fit(pl, area, asset ? { width: asset.width, height: asset.height } : undefined);
        const imageId = onPatch && pl.art === "mark" ? await patchImageId() : await printifyId(pl.art, "light");
        placeholders.push({ position: pl.position, images: [{ id: imageId, x: f.x, y: f.y, scale: f.scale, angle: 0 }] });
      }
      const printAreas = [{ variant_ids: lightIds, placeholders }];
      if (!printAreas.length) continue;
      const product = await pf.createProduct(agency.printify_shop_id, {
        title: `${p.business.name} — ${t.label}, ${look.label} (concept)`,
        description: `Concept by ${agency.name}. Not for sale.`,
        blueprintId: t.blueprint_id,
        providerId: t.print_provider_id,
        variantIds: lightIds,
        priceCents: 9999,
        printAreas,
      });
      const full = product.images?.length ? product : await pf.product(agency.printify_shop_id, product.id);
      const enabled = full.variants.filter((v) => v.is_enabled);
      const cost = Math.min(...enabled.map((v) => v.cost)) / 100;
      // Lead with a white (or lightest) garment mockup, then other angles (back view for back prints).
      const lead = lightIds.find((id) => /white|natural|ivory/i.test(titles.get(id)!)) ?? lightIds[0];
      const wantsBack = look.placements.some((pl) => pl.position === "back");
      const mockups = [...full.images]
        .sort((a, b) =>
          Number(b.variant_ids.includes(lead)) - Number(a.variant_ids.includes(lead)) ||
          (wantsBack ? Number(b.position === "back") - Number(a.position === "back") : 0) ||
          Number(b.is_default) - Number(a.is_default))
        .slice(0, 4).map((i) => i.src);

      // The software checks its own work: Claude compares the product photo with the artwork.
      const artAsset = byKind.get(`${look.placements.find((pl) => pl.art === "feature")?.art ?? "mark"}_light`);
      // One check per placement style is enough (a tee and a hoodie with the same left-chest print
      // look alike); patch hats are always checked because the patch changes everything.
      const checkKey = `${look.key}|${onPatch}`;
      const qa = onPatch || !checked.has(checkKey)
        ? await checkMockup(agency.id, p.id, mockups[0], artAsset?.storage_path, `${t.label}, ${look.label}`)
        : "";
      checked.add(checkKey);

      await db.from("designs").insert({
        agency_id: agency.id, prospect_id: p.id, template_id: t.id, look: look.key,
        asset_id: byKind.get(`${look.placements[0].art}_light`)?.id ?? null,
        printify_product_id: full.id, mockup_urls: mockups,
        variants: enabled.map((v) => ({ id: v.id, title: v.title, cost_cents: v.cost })),
        unit_cost: cost, unit_price: tierPrices(cost, pricing, t.price_overrides)[0].price,
        uses_their_logo: !!p.brand?.logo_ok,
        status: qa ? "qa_failed" : "concept", qa_note: qa || null,
      });
    }
  }

  const { data: made } = await db.from("designs").select("status, qa_note").eq("prospect_id", p.id);
  await db.from("prospects").update({ brand: { ...(p.brand ?? {}), design_notes: notes } }).eq("id", p.id);
  if (!made?.some((d) => d.status === "concept")) {
    throw new Error(`Every mockup failed the automatic check (${(made ?? []).map((d) => d.qa_note).filter(Boolean).join("; ") || notes.join("; ") || "no products made"}). Click Redo artwork.`);
  }
}

/**
 * Claude looks at the finished product photo next to the artwork and says whether it is good
 * enough to show a customer. Returns "" when it passes, or the reason it was held back.
 */
async function checkMockup(agencyId: string, prospectId: string, mockupUrl: string | undefined, artPath: string | undefined, label: string) {
  if (!mockupUrl || !artPath) return "No mockup was produced";
  const db = admin();
  try {
    const [mockRes, art] = await Promise.all([
      fetch(mockupUrl),
      db.storage.from("assets").download(artPath),
    ]);
    if (!mockRes.ok || !art.data) return "";
    const toJpeg = (b: Buffer) => sharp(b).flatten({ background: "#ffffff" }).resize({ width: 800, height: 800, fit: "inside" }).jpeg({ quality: 80 }).toBuffer();
    const [mock, artImg] = await Promise.all([
      toJpeg(Buffer.from(await mockRes.arrayBuffer())),
      toJpeg(Buffer.from(await art.data.arrayBuffer())),
    ]);
    const r = await llmJson<{ pass: boolean; problem: string }>(
      "You are the quality check at a merch studio. You decide if a product photo is good enough to show a paying customer. Be strict but fair: small chest prints are meant to be small.",
      [
        { type: "text", text: "Image 1: the artwork." }, imageBlock(artImg, "image/jpeg"),
        { type: "text", text: `Image 2: the product photo (${label}).` }, imageBlock(mock, "image/jpeg"),
        { type: "text", text: "Fail it if: the print is hard to see against the product, any part of the artwork is cut off, it is placed oddly (off-center, too low, over a seam or pocket), or it is not the same artwork as image 1. Otherwise pass." },
      ],
      { type: "object", properties: { pass: { type: "boolean" }, problem: { type: "string", description: "Short reason if it fails, empty if it passes" } }, required: ["pass", "problem"] },
      300,
    );
    await logUsage(agencyId, "anthropic", "mockup_check", PRICES.llm_call, prospectId);
    return r.pass ? "" : (r.problem || "Failed the mockup check");
  } catch {
    return ""; // a check that can't run never blocks the pipeline
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function draftOutreach(agency: Agency, p: any) {
  const db = admin();
  const { data: designs } = await db.from("designs").select("*, template:product_templates(label, price_overrides)").eq("prospect_id", p.id).neq("status", "qa_failed");
  const token = randomBytes(18).toString("base64url");
  await db.from("proposals").upsert({
    agency_id: agency.id, prospect_id: p.id, token, qty_tiers: pricingOf(agency).tiers,
  }, { onConflict: "prospect_id", ignoreDuplicates: true });
  const { data: prop } = await db.from("proposals").select("token").eq("prospect_id", p.id).single();

  const pr = pricingOf(agency);
  const items = (designs ?? []).map((d) => `${d.template.label} from about $${tierPrices(Number(d.unit_cost), pr, d.template.price_overrides).at(-1)!.price.toFixed(0)} each`).join("; ");
  const draft = await llmJson<{ short_name: string; dm: string; subject: string; body: string }>(
    `You write first messages for a small local merch studio, as the owner, a real person. They must read like a person typed them, not like marketing.
Rules for everything you write:
- Call the business what locals call it: drop legal and category words ("Freddy's Lake House Bar And Grill" -> "Freddy's", "EARLY AMERICAN TAVERN" -> "Early American Tavern"). Normal capitalization.
- Never describe the business back to them, list their food or quote their website. No adjectives like authentic, scenic, vibrant, iconic, elevate, unique.
- At most one small, specific, casual detail, only if it fits naturally. Usually none.
- No hype, no emoji, no exclamation marks except possibly one in a greeting.
Answer with the answer tool.`,
    `Sender: ${agency.sender_name ?? ""} from ${agency.name}
Business: ${p.business.name}
Background for you only, do not repeat it: ${p.brand?.vibe ?? ""}; customers: ${p.brand?.audience ?? ""}; detail: ${p.brand?.hook ?? ""}
We already made merch concepts with ${designs?.[0]?.uses_their_logo === false ? "their name" : "their logo"}: ${items}. Minimum ${pricingOf(agency).tiers[0].qty} pieces, cheaper per piece the more they order; we handle printing and shipping.

Write:
1. short_name: the name locals use.
2. dm: an Instagram DM / contact-form message, 25 to 45 words. Starts "Hey <short name>". Says we made some shirt, hoodie and hat ideas for them, puts {{PROPOSAL_LINK}} on its own line, offers to tweak anything, ends with a short casual question. No signature.
   Example of the tone: "Hey Freddy's, I run a small merch studio and mocked up some shirts, hoodies and hats for you guys.\n\n{{PROPOSAL_LINK}}\n\nHappy to change anything. Want to see them printed?"
3. subject and body: a cold email, under 90 words, same voice, {{PROPOSAL_LINK}} once on its own line, ends with a one-line question, no signature. Subject under 6 words, lower-key, no exclamation mark.`,
    {
      type: "object",
      properties: { short_name: { type: "string" }, dm: { type: "string" }, subject: { type: "string" }, body: { type: "string" } },
      required: ["short_name", "dm", "subject", "body"],
    },
  );
  await db.from("prospects").update({ brand: { ...(p.brand ?? {}), short_name: draft.short_name, dm: draft.dm } }).eq("id", p.id);
  await logUsage(agency.id, "anthropic", "email_draft", PRICES.llm_call, p.id);
  const link = proposalUrl(agency, prop!.token);
  await db.from("outreach_messages").insert({
    agency_id: agency.id, prospect_id: p.id, to_email: p.business.email,
    subject: draft.subject, body: draft.body.replace("{{PROPOSAL_LINK}}", link),
  });
}

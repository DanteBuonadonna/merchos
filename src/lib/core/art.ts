import sharp from "sharp";
import { admin } from "@/lib/supabase/admin";
import { llmJson, imageBlock } from "@/lib/adapters/llm";
import { generateImage, DRAFT_MODELS } from "@/lib/adapters/gemini";
import { cutOutBackground, prepareLogo, inkMask, paintMask } from "@/lib/adapters/artwork";
import { logUsage, PRICES } from "@/lib/usage";
import type { Agency } from "@/lib/session";
import { chargeCredit } from "@/lib/credits";

/** The two artworks every business gets. Products are offered in light garment colors only, so one version each. */
export const ART_KINDS = ["mark_light", "feature_light"] as const;
export type ArtKind = (typeof ART_KINDS)[number];
type Brief = { prompt: string; texts: string[] };
type Briefs = { mark: Brief; feature: Brief };

const FLAT = "Flat screen-print merch artwork only, centered on a plain solid pure-white background. No shirt, no mockup, no frame, no shadows, no gradients, no paper texture, no photo effects. Clean vector-style edges.";

function contrastWithWhite(hex: string) {
  const c = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return 1.05 / (l + 0.05);
}

function town(address?: string) {
  const parts = (address ?? "").split(",").map((s) => s.trim());
  // "15 Main St, Sussex, NJ 07461, USA" -> "Sussex, NJ"
  return parts.length >= 3 ? `${parts[parts.length - 3]}, ${parts[parts.length - 2].split(" ")[0]}` : "";
}

async function writeBriefs(agency: Agency, p: { id: string; business: { name: string; address: string; types: string[] }; brand: Record<string, unknown> }, hasLogo: boolean) {
  const briefs = await llmJson<Briefs>(
    `You are the art director of ${agency.name}, a studio that makes premium merch for local businesses (bars, gyms, cafés, clubs).
House style: understated and premium, like a good streetwear or heritage brand. Never clip-art, never cheesy.
You write image-generation prompts for two artworks:
1. "mark": a small chest or hat mark. One ink color only, drawn as ink on nothing: no filled circles, boxes or badges behind the lettering, no white fills anywhere; the garment color shows through every gap. Bold simple shapes and lettering that embroider cleanly. Two text lines at most.
2. "feature": a back or full-front graphic. Two or three ink colors. A vintage or retro illustration tied to what the business is and where it is, with the name set in strong lettering.
Never draw buildings, storefronts, houses, bridges, landmarks, street scenes or people: you don't know what their place or their people look like, and a wrong building is worse than none. Use objects and symbols instead (drinks, food, tools of their trade, animals, plants, local nature, simple badges of motifs).
All art prints on light garments (white, natural, light grey), so use medium-to-dark inks that read clearly on white; no white or cream as a main ink.
Rules: use the exact business name as given (fix only obvious ALL-CAPS shouting into a nicer case if it suits the style). Only add the town and state as secondary text. Never invent dates, slogans or facts. Put every word that must appear in the art in double quotes inside the prompt, and list each of them in "texts".`,
    `Business: ${p.business.name}
Type: ${(p.business.types ?? []).slice(0, 4).join(", ")}
Town: ${town(p.business.address)}
Look and personality: ${String(p.brand.vibe ?? "")}
Customers: ${String(p.brand.audience ?? "")}
Design ORIGINAL artwork in the house style, as a good studio would for a rebrand. Do not copy their existing logo.${hasLogo ? " Their current logo is given to the image model as loose inspiration only (a symbol idea or a color to echo): tell it to create a new, cleaner design rather than reproduce the logo." : ""}
Write both prompts. Each prompt must describe composition, lettering style, the illustration (for feature) and the exact ink colors.`,
    {
      type: "object",
      properties: {
        mark: { type: "object", properties: { prompt: { type: "string" }, texts: { type: "array", items: { type: "string" } } }, required: ["prompt", "texts"] },
        feature: { type: "object", properties: { prompt: { type: "string" }, texts: { type: "array", items: { type: "string" } } }, required: ["prompt", "texts"] },
      },
      required: ["mark", "feature"],
    },
  );
  await logUsage(agency.id, "anthropic", "art_briefs", PRICES.llm_call, p.id);
  return briefs;
}

/** Claude looks at the artwork and checks every required word is spelled exactly and it is print-ready. */
export async function proofread(agencyId: string, prospectId: string, png: Buffer, texts: string[]) {
  const small = await sharp(png).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  const r = await llmJson<{ text_correct: boolean; print_ready: boolean; problems: string }>(
    "You proofread merch artwork before it is printed. Be strict about spelling: every letter must match.",
    [
      imageBlock(small),
      { type: "text", text: `Required text, exactly as written (case may differ): ${texts.map((t) => `"${t}"`).join(", ")}.
Check: is every required text present and spelled exactly, with no extra garbled words? Is it flat artwork with clean edges (no shirt, no photo effects, no gradients)?` },
    ],
    { type: "object", properties: { text_correct: { type: "boolean" }, print_ready: { type: "boolean" }, problems: { type: "string" } }, required: ["text_correct", "print_ready", "problems"] },
    400,
  );
  await logUsage(agencyId, "anthropic", "proofread", PRICES.llm_call, prospectId);
  return r;
}

async function fetchBuffer(url: string) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 MerchOSBot" } });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch { return null; }
}

/** Generate, proofread (one retry), and return the raw image plus any warning. */
async function makeChecked(agencyId: string, prospectId: string, prompt: string, texts: string[], refs: { data: Buffer; mime: string }[]) {
  let warning = "";
  let raw: Buffer | null = null;
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    // Both attempts on the fast, low-cost model; a redraw gets told what went wrong.
    raw = await generateImage(prompt + note, refs, DRAFT_MODELS);
    await logUsage(agencyId, "google", "image_draft", PRICES.image_draft, prospectId);
    const check = await proofread(agencyId, prospectId, raw, texts);
    if (check.text_correct && check.print_ready) return { raw, warning: "" };
    warning = check.problems;
    note = `\nIMPORTANT: a previous attempt had these problems, avoid them: ${check.problems}. Spell every quoted word exactly.`;
  }
  return { raw: raw!, warning };
}

type Ref = { data: Buffer; mime: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Prospect = any;

/** Logo check, credit and art briefs: everything before the images. Returns the updated brand. */
export async function prepareArt(agency: Agency, p: Prospect) {
  const db = admin();
  const brand = { ...(p.brand ?? {}) };
  if (brand.logo_ok === undefined) {
    let ok = false;
    for (const url of (brand.logo_candidates ?? []).slice(0, 4)) {
      const buf = await fetchBuffer(url);
      if (!buf) continue;
      try {
        const logo = await prepareLogo(buf);
        if (logo) {
          await db.storage.from("assets").upload(`${agency.id}/${p.id}/logo.png`, logo.png, { contentType: "image/png", upsert: true });
          ok = true;
          break;
        }
      } catch { /* try the next candidate */ }
    }
    brand.logo_ok = ok;
  }
  if (!brand.art_briefs) {
    // The costly part starts here, so this is where a credit is taken (again on a redo).
    await chargeCredit(agency, p.id, brand.redo_count ? "redo" : "design");
    brand.art_briefs = await writeBriefs(agency, p, !!brand.logo_ok);
  }
  await db.from("prospects").update({ brand }).eq("id", p.id);
  p.brand = brand;
  return brand;
}

/** The exact image request for one artwork: prompt, words to proofread, reference images. */
export async function artRequest(agency: Agency, p: Prospect, kind: ArtKind) {
  const brand = p.brand ?? {};
  const base = kind.split("_")[0] as "mark" | "feature";
  const brief = (brand.art_briefs as Briefs)[base];
  const refs: Ref[] = [];
  if (base === "mark" && brand.logo_ok) {
    const { data } = await admin().storage.from("assets").download(`${agency.id}/${p.id}/logo.png`);
    if (data) refs.push({ data: await sharp(Buffer.from(await data.arrayBuffer())).flatten({ background: "#ffffff" }).png().toBuffer(), mime: "image/png" });
  }
  const extra = base === "mark" ? "\nOne solid ink color on white. Ink only: no filled shapes behind the text, no shading, no outlines-within-outlines." : "";
  return { prompt: `${brief.prompt}\n${FLAT}${extra}`, texts: brief.texts, refs };
}

/** Turns a raw drawing into print-ready art (one solid ink for marks, cut-out for features). */
async function toPrint(raw: Buffer, base: "mark" | "feature") {
  if (base === "mark") {
    // The mark is always a single solid ink, painted by the app: crisp, no fills, never invisible.
    const { mask, inkColor } = await inkMask(raw);
    const ink = contrastWithWhite(inkColor) >= 3 ? inkColor : "#141414";
    return { print: await paintMask(mask, ink), ink };
  }
  return { print: await cutOutBackground(raw, 3600), ink: undefined };
}

/** Stores a finished artwork (raw + print) as the business's current version of that kind. */
async function storeArt(agency: Agency, p: Prospect, kind: ArtKind, raw: Buffer, warning: string) {
  const db = admin();
  const base = kind.split("_")[0] as "mark" | "feature";
  // Every version gets new file names, so browsers and the CDN never show an older one.
  const stamp = Date.now();
  const rawPath = `${agency.id}/${p.id}/raw-${kind}-${stamp}.png`;
  const printPath = `${agency.id}/${p.id}/${kind}-${stamp}.png`;
  const { print, ink } = await toPrint(raw, base);
  await db.storage.from("assets").upload(rawPath, raw, { contentType: "image/png", upsert: true });
  await db.storage.from("assets").upload(printPath, print, { contentType: "image/png", upsert: true });
  const meta = await sharp(print).metadata();
  await db.from("assets").delete().eq("prospect_id", p.id).eq("kind", kind);
  await db.from("assets").insert({ agency_id: agency.id, prospect_id: p.id, kind, storage_path: printPath, width: meta.width, height: meta.height });
  const { data: cur } = await db.from("prospects").select("brand").eq("id", p.id).single();
  const brand = { ...(cur?.brand ?? {}) };
  brand[`raw_${base}`] = rawPath;
  if (ink) brand.mark_ink = ink;
  brand.art_warnings = { ...(brand.art_warnings ?? {}), [kind]: warning || undefined };
  if (brand.pending) { delete brand.pending[kind]; }
  await db.from("prospects").update({ brand }).eq("id", p.id);
  p.brand = brand;
}

/**
 * Makes the next missing artwork for a prospect. Call repeatedly; returns true once all exist.
 * One image per call keeps each request well inside the hosting time limit.
 * Artwork already drawn by an overnight batch is proofread and used instead of drawing again.
 */
export async function makeNextArt(agency: Agency, p: Prospect): Promise<boolean> {
  const db = admin();
  if (!p.brand?.art_briefs || p.brand?.logo_ok === undefined) {
    await prepareArt(agency, p);
    return false;
  }
  const { data: existing } = await db.from("assets").select("kind").eq("prospect_id", p.id);
  const have = new Set((existing ?? []).map((a) => a.kind));
  const next = ART_KINDS.find((k) => !have.has(k));
  if (!next) return true;

  const req = await artRequest(agency, p, next);
  const pendingPath = p.brand?.pending?.[next] as string | undefined;
  if (pendingPath) {
    const { data } = await db.storage.from("assets").download(pendingPath);
    if (data) {
      const raw = Buffer.from(await data.arrayBuffer());
      const check = await proofread(agency.id, p.id, raw, req.texts);
      if (check.text_correct && check.print_ready) {
        await storeArt(agency, p, next, raw, "");
        return next === ART_KINDS[ART_KINDS.length - 1];
      }
    }
  }
  const { raw, warning } = await makeChecked(agency.id, p.id, req.prompt, req.texts, req.refs);
  await storeArt(agency, p, next, raw, warning);
  return next === ART_KINDS[ART_KINDS.length - 1];
}

/**
 * A new version of one artwork from the studio's or the customer's instructions, Nano Banana style:
 * the current artwork plus any uploaded images go in as references. Saved as a candidate to review.
 */
export async function reviseArt(agency: Agency, p: Prospect, kind: ArtKind, instructions: string, uploads: Ref[]) {
  const db = admin();
  const base = kind.split("_")[0] as "mark" | "feature";
  const refs: Ref[] = [];
  const rawPath = p.brand?.[`raw_${base}`] as string | undefined;
  if (rawPath) {
    const { data } = await db.storage.from("assets").download(rawPath);
    if (data) refs.push({ data: Buffer.from(await data.arrayBuffer()), mime: "image/png" });
  }
  for (const u of uploads.slice(0, 4)) {
    refs.push({ data: await sharp(u.data).flatten({ background: "#ffffff" }).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).png().toBuffer(), mime: "image/png" });
  }
  const prompt = `${refs.length && rawPath ? "The first image is the current artwork. " : ""}${uploads.length ? `The ${rawPath ? "other images are" : "images are"} references from the customer (for example their logo): follow them closely where the instructions say so. ` : ""}
Make a new version of this ${base === "mark" ? "small one-ink chest mark" : "full-front merch graphic"} with these changes: ${instructions}
Keep everything the instructions don't mention. Spell every word exactly.
${FLAT}${base === "mark" ? "\nOne solid ink color on white. Ink only: no filled shapes behind the text." : ""}`;
  const raw = await generateImage(prompt, refs, DRAFT_MODELS);
  await logUsage(agency.id, "google", "image_edit", PRICES.image_draft, p.id);
  const stamp = Date.now();
  const candRaw = `${agency.id}/${p.id}/candidate-raw-${kind}-${stamp}.png`;
  const candPrint = `${agency.id}/${p.id}/candidate-${kind}-${stamp}.png`;
  const { print } = await toPrint(raw, base);
  await db.storage.from("assets").upload(candRaw, raw, { contentType: "image/png", upsert: true });
  await db.storage.from("assets").upload(candPrint, print, { contentType: "image/png", upsert: true });
  const { data: cur } = await db.from("prospects").select("brand").eq("id", p.id).single();
  const brand = { ...(cur?.brand ?? {}) };
  brand.candidates = { ...(brand.candidates ?? {}), [kind]: { raw: candRaw, print: candPrint, instructions, at: new Date().toISOString() } };
  await db.from("prospects").update({ brand }).eq("id", p.id);
  return candPrint;
}

/** Makes a reviewed candidate the current artwork, and clears the products so they're rebuilt with it. */
export async function acceptCandidate(agency: Agency, p: Prospect, kind: ArtKind) {
  const db = admin();
  const cand = p.brand?.candidates?.[kind];
  if (!cand) throw new Error("No new version to use");
  const { data } = await db.storage.from("assets").download(cand.raw);
  if (!data) throw new Error("New version not found");
  await storeArt(agency, p, kind, Buffer.from(await data.arrayBuffer()), "");
  const brand = { ...(p.brand ?? {}) };
  if (brand.candidates) delete brand.candidates[kind];
  await db.from("prospects").update({ brand }).eq("id", p.id);
  await clearProducts(agency.id, p.id);
}

/** Removes products and unsent messages so the pipeline rebuilds them from the current artwork. */
export async function clearProducts(agencyId: string, prospectId: string) {
  const db = admin();
  await db.from("outreach_messages").delete().eq("prospect_id", prospectId).eq("agency_id", agencyId).in("status", ["draft", "approved"]);
  await db.from("designs").delete().eq("prospect_id", prospectId).eq("agency_id", agencyId);
  await db.from("prospects").update({ stage: "art_ready", error: null }).eq("id", prospectId).eq("agency_id", agencyId);
}

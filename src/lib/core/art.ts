import sharp from "sharp";
import { admin } from "@/lib/supabase/admin";
import { llmJson, imageBlock } from "@/lib/adapters/llm";
import { generateImage, DRAFT_MODELS, BEST_MODELS } from "@/lib/adapters/gemini";
import { cutOutBackground, prepareLogo, inkMask, paintMask, ensureContrast } from "@/lib/adapters/artwork";
import { logUsage, PRICES } from "@/lib/usage";
import type { Agency } from "@/lib/session";
import { chargeCredit } from "@/lib/credits";

/** The two artworks every business gets. Products are offered in light garment colors only, so one version each. */
export const ART_KINDS = ["mark_light", "feature_light"] as const;
export type ArtKind = (typeof ART_KINDS)[number];
type Brief = { prompt: string; texts: string[] };
type Briefs = { mark: Brief; feature: Brief };

const FLAT = "Flat screen-print merch artwork only, centered on a plain solid pure-white background. No shirt, no mockup, no frame, no shadows, no gradients, no paper texture, no photo effects. Clean vector-style edges.";
const LIGHT_INK = "#F4F1EA";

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
async function proofread(agencyId: string, prospectId: string, png: Buffer, texts: string[]) {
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
    // First draft on the cheaper model; a redraw (after a failed proofread) uses the best one.
    raw = await generateImage(prompt + note, refs, attempt === 0 ? DRAFT_MODELS : BEST_MODELS);
    await logUsage(agencyId, "google", attempt === 0 ? "image_draft" : "image_generation", attempt === 0 ? PRICES.image_draft : PRICES.image_generation, prospectId);
    const check = await proofread(agencyId, prospectId, raw, texts);
    if (check.text_correct && check.print_ready) return { raw, warning: "" };
    warning = check.problems;
    note = `\nIMPORTANT: a previous attempt had these problems, avoid them: ${check.problems}. Spell every quoted word exactly.`;
  }
  return { raw: raw!, warning };
}

/**
 * Makes the next missing artwork for a prospect. Call repeatedly; returns true once all four exist.
 * One image per call keeps each request well inside the hosting time limit.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function makeNextArt(agency: Agency, p: any): Promise<boolean> {
  const db = admin();
  const brand = { ...(p.brand ?? {}) };
  const save = (patch: Record<string, unknown>) => db.from("prospects").update({ brand: { ...brand, ...patch } }).eq("id", p.id);

  // Is their logo clean enough to build the mark from?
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
    await save({});
    return false;
  }
  const briefs = brand.art_briefs as Briefs;

  const { data: existing } = await db.from("assets").select("kind, storage_path").eq("prospect_id", p.id);
  const have = new Set((existing ?? []).map((a) => a.kind));
  const next = ART_KINDS.find((k) => !have.has(k));
  if (!next) return true;

  const [base, ground] = next.split("_") as ["mark" | "feature", "light" | "dark"];
  const brief = briefs[base];
  const warnings: Record<string, string> = { ...(brand.art_warnings ?? {}) };
  let print: Buffer;

  // Every generation gets new file names, so browsers and the CDN never show an older version.
  const stamp = Date.now();
  const path = (name: string) => `${agency.id}/${p.id}/${name}-${stamp}.png`;

  if (ground === "light") {
    const refs: { data: Buffer; mime: string }[] = [];
    if (base === "mark" && brand.logo_ok) {
      const { data } = await db.storage.from("assets").download(`${agency.id}/${p.id}/logo.png`);
      if (data) refs.push({ data: await sharp(Buffer.from(await data.arrayBuffer())).flatten({ background: "#ffffff" }).png().toBuffer(), mime: "image/png" });
    }
    const extra = base === "mark" ? "\nOne solid ink color on white. Ink only: no filled shapes behind the text, no shading, no outlines-within-outlines." : "";
    const { raw, warning } = await makeChecked(agency.id, p.id, `${brief.prompt}\n${FLAT}${extra}`, brief.texts, refs);
    if (warning) warnings[next] = warning;
    const rawPath = path(`raw-${next}`);
    await db.storage.from("assets").upload(rawPath, raw, { contentType: "image/png", upsert: true });
    brand[`raw_${base}`] = rawPath;
    if (base === "mark") {
      // The mark is always a single solid ink, painted by the app: crisp, no fills, never invisible.
      const { mask, inkColor } = await inkMask(raw);
      const ink = contrastWithWhite(inkColor) >= 3 ? inkColor : "#141414";
      brand.mark_ink = ink;
      print = await paintMask(mask, ink);
    } else {
      print = await cutOutBackground(raw, 3600);
    }
  } else {
    // Dark-garment versions are made in code from the approved art (no AI cost).
    const rawPath = brand[`raw_${base}`] as string | undefined;
    if (!rawPath) throw new Error("Missing light artwork; redo artwork");
    if (base === "mark") {
      const { data } = await db.storage.from("assets").download(rawPath);
      const { mask } = await inkMask(Buffer.from(await data!.arrayBuffer()));
      print = await paintMask(mask, LIGHT_INK);
    } else {
      const lightAsset = (existing ?? []).find((a) => a.kind === "feature_light") as { storage_path?: string } | undefined;
      const { data } = await db.storage.from("assets").download(lightAsset!.storage_path!);
      // Keep every color that shows on dark fabric; only swap the ones that would disappear.
      print = await ensureContrast(Buffer.from(await data!.arrayBuffer()), "#1f1f1f", LIGHT_INK);
    }
  }

  const printPath = path(next);
  await db.storage.from("assets").upload(printPath, print, { contentType: "image/png", upsert: true });
  const meta = await sharp(print).metadata();
  await db.from("assets").insert({
    agency_id: agency.id, prospect_id: p.id, kind: next,
    storage_path: printPath, width: meta.width, height: meta.height,
  });
  await save({ art_warnings: warnings });
  return next === ART_KINDS[ART_KINDS.length - 1];
}

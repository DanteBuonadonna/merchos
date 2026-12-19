import sharp from "sharp";
import { admin } from "@/lib/supabase/admin";
import { llmJson, imageBlock } from "@/lib/adapters/llm";
import { generateImage } from "@/lib/adapters/gemini";
import { cutOutBackground, isSingleInk, prepareLogo, recolor } from "@/lib/adapters/artwork";
import { logUsage, PRICES } from "@/lib/usage";
import type { Agency } from "@/lib/session";

/** The two artworks every business gets, each in a version for light and for dark garments. */
export const ART_KINDS = ["mark_light", "feature_light", "mark_dark", "feature_dark"] as const;
export type ArtKind = (typeof ART_KINDS)[number];
type Brief = { prompt: string; texts: string[] };
type Briefs = { mark: Brief; feature: Brief };

const FLAT = "Flat screen-print merch artwork only, centered on a plain solid pure-white background. No shirt, no mockup, no frame, no shadows, no gradients, no paper texture, no photo effects. Clean vector-style edges.";
const LIGHT_INK = "#F4F1EA";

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
1. "mark": a small chest or hat mark. One ink color only. Bold simple shapes and lettering that embroider cleanly. Two text lines at most.
2. "feature": a back or full-front graphic. Two or three ink colors. A vintage or retro illustration tied to what the business is and where it is, with the name set in strong lettering.
Rules: use the exact business name as given (fix only obvious ALL-CAPS shouting into a nicer case if it suits the style). Only add the town and state as secondary text. Never invent dates, slogans or facts. Put every word that must appear in the art in double quotes inside the prompt, and list each of them in "texts".`,
    `Business: ${p.business.name}
Type: ${(p.business.types ?? []).slice(0, 4).join(", ")}
Town: ${town(p.business.address)}
Look and personality: ${String(p.brand.vibe ?? "")}
Customers: ${String(p.brand.audience ?? "")}
${hasLogo ? "Their real logo will be given to the image model as a reference for the mark: tell it to redraw that logo cleanly as flat one-color artwork rather than invent a new symbol." : "They have no usable logo: design an original mark from their name."}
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
    raw = await generateImage(prompt + note, refs);
    await logUsage(agencyId, "google", "image_generation", PRICES.image_generation, prospectId);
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
    brand.art_briefs = await writeBriefs(agency, p, !!brand.logo_ok);
    await save({});
    return false;
  }
  const briefs = brand.art_briefs as Briefs;

  const { data: existing } = await db.from("assets").select("kind").eq("prospect_id", p.id);
  const have = new Set((existing ?? []).map((a) => a.kind));
  const next = ART_KINDS.find((k) => !have.has(k));
  if (!next) return true;

  const [base, ground] = next.split("_") as ["mark" | "feature", "light" | "dark"];
  const brief = briefs[base];
  const warnings: Record<string, string> = { ...(brand.art_warnings ?? {}) };
  let print: Buffer;

  if (ground === "light") {
    const refs: { data: Buffer; mime: string }[] = [];
    if (base === "mark" && brand.logo_ok) {
      const { data } = await db.storage.from("assets").download(`${agency.id}/${p.id}/logo.png`);
      if (data) refs.push({ data: await sharp(Buffer.from(await data.arrayBuffer())).flatten({ background: "#ffffff" }).png().toBuffer(), mime: "image/png" });
    }
    const { raw, warning } = await makeChecked(agency.id, p.id, `${brief.prompt}\n${FLAT}`, brief.texts, refs);
    if (warning) warnings[next] = warning;
    await db.storage.from("assets").upload(`${agency.id}/${p.id}/raw-${next}.png`, raw, { contentType: "image/png", upsert: true });
    print = await cutOutBackground(raw);
  } else {
    // Version for dark garments: recolor one-ink art, otherwise have the model re-ink the approved artwork.
    const { data: lightPrint } = await db.storage.from("assets").download(`${agency.id}/${p.id}/${base}_light.png`);
    const light = Buffer.from(await lightPrint!.arrayBuffer());
    if (await isSingleInk(light)) {
      print = await recolor(light, LIGHT_INK);
    } else {
      const { data: rawLight } = await db.storage.from("assets").download(`${agency.id}/${p.id}/raw-${base}_light.png`);
      const ref = Buffer.from(await rawLight!.arrayBuffer());
      const { raw, warning } = await makeChecked(
        agency.id, p.id,
        `Recreate this exact artwork for printing on a black t-shirt: identical layout, lettering, spelling and illustration. Change black and very dark inks to off-white ${LIGHT_INK}; keep accent colors, brightened slightly so they read on black. Place it on a plain solid pure-black background. No shirt, no mockup, no shadows, no gradients.`,
        brief.texts, [{ data: ref, mime: "image/png" }],
      );
      if (warning) warnings[next] = warning;
      print = await cutOutBackground(raw);
    }
  }

  await db.storage.from("assets").upload(`${agency.id}/${p.id}/${next}.png`, print, { contentType: "image/png", upsert: true });
  const meta = await sharp(print).metadata();
  await db.from("assets").insert({
    agency_id: agency.id, prospect_id: p.id, kind: next,
    storage_path: `${agency.id}/${p.id}/${next}.png`, width: meta.width, height: meta.height,
  });
  await save({ art_warnings: warnings });
  return next === ART_KINDS[ART_KINDS.length - 1];
}

import path from "path";
import { readFile } from "fs/promises";
import sharp from "sharp";
import JSZip from "jszip";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { lookByKey, colorOf } from "@/lib/catalog";

const font = (f: string) => readFile(path.join(process.cwd(), "node_modules/@fontsource", f));

/** Everything made for one business: the business, artwork paths and approved designs. */
async function load(prospectId: string, agencyId?: string) {
  const db = admin();
  let q = db.from("prospects").select("id, agency_id, business:businesses(name, address), agency:agencies(name, sender_email, min_order_qty)").eq("id", prospectId);
  if (agencyId) q = q.eq("agency_id", agencyId);
  const { data: p } = await q.single();
  if (!p) throw new Error("Not found");
  const [{ data: assets }, { data: designs }, { data: prop }] = await Promise.all([
    db.from("assets").select("kind, storage_path").eq("prospect_id", prospectId).in("kind", ["mark_light", "feature_light"]),
    db.from("designs").select("look, mockup_urls, unit_price, variants, template:product_templates(label)").eq("prospect_id", prospectId).neq("status", "qa_failed").order("created_at"),
    db.from("proposals").select("token").eq("prospect_id", prospectId).maybeSingle(),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { p: p as any, assets: assets ?? [], designs: (designs ?? []) as any[], token: prop?.token as string | undefined };
}

const slug = (s: string) => s.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");

async function art(path: string) {
  const { data } = await admin().storage.from("assets").download(path);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}
async function remote(url: string) {
  try { const r = await fetch(url); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; } catch { return null; }
}

/** A zip with the print-ready artwork PNGs and every product mockup as PNG. */
export async function buildZip(prospectId: string, agencyId: string) {
  const { p, assets, designs } = await load(prospectId, agencyId);
  const zip = new JSZip();
  const name = slug(p.business.name);
  for (const a of assets) {
    const buf = await art(a.storage_path);
    if (buf) zip.file(`artwork/${name}-${a.kind === "mark_light" ? "chest-mark" : "feature-graphic"}.png`, buf);
  }
  await Promise.all(designs.map(async (d, i) => {
    const buf = d.mockup_urls[0] ? await remote(d.mockup_urls[0]) : null;
    if (buf) zip.file(`mockups/${String(i + 1).padStart(2, "0")}-${slug(`${d.template.label} ${lookByKey(d.look)?.label ?? ""}`)}.png`, await sharp(buf).png().toBuffer());
  }));
  return { bytes: await zip.generateAsync({ type: "nodebuffer" }), filename: `${name}-merch.zip` };
}

const INK = rgb(0.06, 0.06, 0.055);
const MUTED = rgb(0.45, 0.45, 0.43);
const PAPER = rgb(0.965, 0.96, 0.945);
const SIGNAL = rgb(1, 0.333, 0.11);

/** A landscape lookbook PDF: cover, one page per product, then pricing and the link to order. */
export async function buildPdf(prospectId: string, agencyId?: string) {
  const { p, assets, designs, token } = await load(prospectId, agencyId);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [head, body, mono] = await Promise.all([
    doc.embedFont(await font("archivo/files/archivo-latin-800-normal.woff")),
    doc.embedFont(await font("archivo/files/archivo-latin-400-normal.woff")),
    doc.embedFont(await font("jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff")),
  ]);
  const W = 792, H = 612, M = 44;
  const studio = p.agency.name as string;
  const link = token ? `${env.appUrl}/p/${token}` : "";

  const frame = (page: ReturnType<typeof doc.addPage>, n: number) => {
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
    page.drawText(studio.toUpperCase(), { x: M, y: H - M, size: 8, font: mono, color: INK });
    page.drawText(`${String(n).padStart(2, "0")} / ${String(designs.length + 2).padStart(2, "0")}`, { x: W - M - 40, y: H - M, size: 8, font: mono, color: MUTED });
    page.drawLine({ start: { x: M, y: H - M - 10 }, end: { x: W - M, y: H - M - 10 }, thickness: 0.5, color: INK });
  };
  const fitImage = async (buf: Buffer, maxW: number, maxH: number) => {
    const png = await sharp(buf).resize({ width: Math.round(maxW * 2), height: Math.round(maxH * 2), fit: "inside" }).png().toBuffer();
    const img = await doc.embedPng(png);
    const s = Math.min(maxW / img.width, maxH / img.height);
    return { img, w: img.width * s, h: img.height * s };
  };

  // Cover
  const cover = doc.addPage([W, H]);
  frame(cover, 1);
  cover.drawText("MERCH CONCEPTS", { x: M, y: H - 120, size: 9, font: mono, color: SIGNAL });
  const words = String(p.business.name).split(" ");
  let line = "", y = H - 170;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (head.widthOfTextAtSize(next, 44) > 330 && line) { cover.drawText(line, { x: M, y, size: 44, font: head, color: INK }); y -= 48; line = w; } else line = next;
  }
  cover.drawText(line, { x: M, y, size: 44, font: head, color: INK });
  cover.drawText(`${designs.length} products · prepared by ${studio}`, { x: M, y: M + 18, size: 10, font: body, color: MUTED });
  const feature = assets.find((a) => a.kind === "feature_light") ?? assets[0];
  const fBuf = feature ? await art(feature.storage_path) : null;
  if (fBuf) {
    const { img, w, h } = await fitImage(fBuf, 340, 420);
    cover.drawImage(img, { x: W - M - 340 + (340 - w) / 2, y: (H - h) / 2 - 10, width: w, height: h });
  }

  // One page per product
  for (const [i, d] of designs.entries()) {
    const page = doc.addPage([W, H]);
    frame(page, i + 2);
    const mock = d.mockup_urls[0] ? await remote(d.mockup_urls[0]) : null;
    if (mock) {
      page.drawRectangle({ x: M, y: M, width: 440, height: H - 2 * M - 30, color: rgb(1, 1, 1) });
      const { img, w, h } = await fitImage(mock, 420, H - 2 * M - 50);
      page.drawImage(img, { x: M + (440 - w) / 2, y: M + (H - 2 * M - 30 - h) / 2, width: w, height: h });
    }
    const x = M + 470;
    page.drawText(`PRODUCT ${String(i + 1).padStart(2, "0")}`, { x, y: H - 120, size: 8, font: mono, color: SIGNAL });
    page.drawText(d.template.label, { x, y: H - 150, size: 24, font: head, color: INK });
    page.drawText(lookByKey(d.look)?.label ?? "", { x, y: H - 172, size: 12, font: body, color: MUTED });
    page.drawText("PER PIECE", { x, y: H - 230, size: 8, font: mono, color: MUTED });
    page.drawText(`$${Number(d.unit_price).toFixed(2)}`, { x, y: H - 262, size: 30, font: head, color: INK });
    const colors = [...new Set((d.variants as { title: string }[]).map((v) => colorOf(v.title)))].slice(0, 8);
    page.drawText("COLORS", { x, y: H - 310, size: 8, font: mono, color: MUTED });
    colors.forEach((c, k) => page.drawText(c, { x, y: H - 328 - k * 15, size: 10, font: body, color: INK }));
  }

  // Pricing and how to order
  const last = doc.addPage([W, H]);
  frame(last, designs.length + 2);
  last.drawText("HOW TO ORDER", { x: M, y: H - 120, size: 9, font: mono, color: SIGNAL });
  last.drawText("Pick sizes online. We print and ship.", { x: M, y: H - 160, size: 26, font: head, color: INK });
  const min = Number(p.agency.min_order_qty ?? 24);
  [[`${min}+`, "Base price"], [`${min * 2}+`, "5% off every piece"], [`${min * 4}+`, "10% off every piece"]].forEach(([q, t], k) => {
    const bx = M + k * 230;
    last.drawRectangle({ x: bx, y: H - 300, width: 214, height: 90, borderColor: INK, borderWidth: 0.75 });
    last.drawText(q, { x: bx + 16, y: H - 250, size: 22, font: head, color: INK });
    last.drawText(t, { x: bx + 16, y: H - 280, size: 10, font: body, color: MUTED });
  });
  if (link) {
    last.drawText("ORDER PAGE", { x: M, y: 150, size: 8, font: mono, color: MUTED });
    last.drawText(link, { x: M, y: 130, size: 11, font: mono, color: INK });
  }
  last.drawText(`${studio}${p.agency.sender_email ? ` · ${p.agency.sender_email}` : ""}`, { x: M, y: M, size: 9, font: body, color: MUTED });

  return { bytes: Buffer.from(await doc.save()), filename: `${slug(p.business.name)}-lookbook.pdf` };
}

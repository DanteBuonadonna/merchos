import sharp from "sharp";
import * as opentype from "opentype.js";
import { readFileSync } from "fs";
import path from "path";

let font: opentype.Font | null = null;
function archivo() {
  if (!font) {
    const file = path.join(process.cwd(), "node_modules/@fontsource/archivo/files/archivo-latin-800-normal.woff");
    const buf = readFileSync(file);
    font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return font;
}

/**
 * Clean text logo, used when a business has no usable logo file.
 * Text is converted to vector paths, so it never depends on fonts installed on the server.
 */
export async function wordmarkPng(name: string, color: string, width = 2400) {
  const f = archivo();
  const text = name.toUpperCase();
  const size = 200;
  const p = f.getPath(text, 0, size, size, { letterSpacing: 0.02 } as opentype.RenderOptions);
  const bb = p.getBoundingBox();
  const pad = 20;
  const w = Math.ceil(bb.x2 - bb.x1 + pad * 2);
  const h = Math.ceil(bb.y2 - bb.y1 + pad * 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${bb.x1 - pad} ${bb.y1 - pad} ${w} ${h}"><path d="${p.toPathData(2)}" fill="${color}"/></svg>`;
  return sharp(Buffer.from(svg)).resize({ width }).png().toBuffer();
}

/**
 * Turns a downloaded logo into a print-ready transparent PNG:
 * rasterizes SVGs large, trims empty edges and removes a flat white background.
 * Returns null when the file is too small to print cleanly.
 */
export async function prepareLogo(buf: Buffer, minWidth = 400) {
  let img = sharp(buf, { density: 600 });
  const meta = await img.metadata();
  if (meta.format === "svg") img = sharp(buf, { density: 1200 });
  img = img.trim({ threshold: 12 }).ensureAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  if (info.width < minWidth && meta.format !== "svg") return null;

  // If the logo has no transparency, knock out near-white pixels so it doesn't print a white box.
  let hasTransparency = false;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) { hasTransparency = true; break; }
  if (!hasTransparency) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) data[i + 3] = 0;
    }
  }
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .resize({ width: Math.max(info.width, 2400), withoutEnlargement: meta.format !== "svg" })
    .png()
    .toBuffer();
  const out = await sharp(png).metadata();
  return { png, width: out.width ?? info.width, height: out.height ?? info.height };
}

/** Recolors a single-color logo (e.g. white version for dark garments). */
export async function recolor(png: Buffer, hex: string) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

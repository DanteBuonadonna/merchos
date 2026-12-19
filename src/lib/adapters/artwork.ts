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

/**
 * Removes a flat background (white for light-garment art, black for dark-garment art) by
 * flood-filling from the image edges, so white or black areas inside the design are kept.
 * Then trims and upscales to print size.
 */
export async function cutOutBackground(input: Buffer, printWidth = 3600, opts: { everywhere?: boolean } = {}) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  // Background color = average of the four corners.
  const corner = (x: number, y: number) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const cs = [corner(0, 0), corner(w - 1, 0), corner(0, h - 1), corner(w - 1, h - 1)];
  const bg = [0, 1, 2].map((k) => cs.reduce((s, c) => s + c[k], 0) / 4);
  const near = (i: number, tol: number) =>
    Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) < tol;

  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  // "everywhere": remove background-colored pixels inside the design too (letter holes, badge fills).
  if (opts.everywhere) {
    for (let p = 0; p < w * h; p++) if (near(p * 4, 70)) data[p * 4 + 3] = 0;
  }
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p]) continue;
    seen[p] = 1;
    const i = p * 4;
    if (!near(i, 60)) continue;
    data[i + 3] = 0;
    const x = p % w, y = (p - x) / w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  // Soften the edge: pixels next to removed background that are close to it become semi-transparent.
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (data[i + 3] === 0) continue;
    const x = p % w;
    const nb = [p - 1, p + 1, p - w, p + w].filter((q) => q >= 0 && q < w * h && Math.abs((q % w) - x) <= 1);
    if (nb.some((q) => data[q * 4 + 3] === 0) && near(i, 140)) data[i + 3] = 110;
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
  const trimmed = await sharp(png).trim({ threshold: 1 }).toBuffer();
  const meta = await sharp(trimmed).metadata();
  const scale = printWidth / Math.max(meta.width ?? 1, meta.height ?? 1);
  return sharp(trimmed)
    .resize({ width: Math.round((meta.width ?? 1) * scale), height: Math.round((meta.height ?? 1) * scale), kernel: "lanczos3" })
    .png()
    .toBuffer();
}

/** True when nearly all visible pixels are one ink color (safe to recolor for dark garments). */
export async function isSingleInk(png: Buffer) {
  const { data } = await sharp(png).resize({ width: 300, withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map<string, number>();
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    total++;
    const key = [data[i], data[i + 1], data[i + 2]].map((v) => v >> 5).join(",");
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  if (!total) return false;
  const top = Math.max(...buckets.values());
  return top / total > 0.85;
}

/**
 * Makes the dark-garment version of approved artwork without AI: only near-black ink becomes a
 * light ink so it shows on dark fabric; every other color stays exactly as approved.
 */
export async function lightenDarkInks(png: Buffer, hex = "#F4F1EA", threshold = 0.16) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 10) continue;
    const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    if (lum < threshold) { data[i] = r; data[i + 1] = g; data[i + 2] = b; }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/**
 * Turns one-ink artwork drawn on white into a clean ink mask: every pixel's opacity comes from how
 * dark it is, so letter holes and gaps are always empty and edges stay smooth. Returns the mask
 * (white with alpha) and the artwork's own ink color.
 */
export async function inkMask(raw: Buffer) {
  const { data, info } = await sharp(raw).flatten({ background: "#ffffff" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const lum = new Float32Array(n);
  for (let p = 0; p < n; p++) lum[p] = (0.2126 * data[p * 4] + 0.7152 * data[p * 4 + 1] + 0.0722 * data[p * 4 + 2]) / 255;
  // Paper = brightest tones, ink = darkest solid tone (10th percentile).
  const sorted = Float32Array.from(lum).sort();
  const inkL = sorted[Math.floor(n * 0.1)];
  const paperL = sorted[Math.floor(n * 0.9)];
  const span = Math.max(paperL - inkL, 0.15);
  let r = 0, g = 0, b = 0, k = 0;
  const out = Buffer.alloc(n * 4);
  for (let p = 0; p < n; p++) {
    const a = Math.min(1, Math.max(0, (paperL - 0.04 - lum[p]) / (span - 0.08)));
    out[p * 4] = out[p * 4 + 1] = out[p * 4 + 2] = 255;
    out[p * 4 + 3] = Math.round(a * 255);
    if (a > 0.95) { r += data[p * 4]; g += data[p * 4 + 1]; b += data[p * 4 + 2]; k++; }
  }
  const hex = k ? "#" + [r, g, b].map((v) => Math.round(v / k).toString(16).padStart(2, "0")).join("") : "#141414";
  const mask = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  return { mask, inkColor: hex };
}

/** Paints an ink mask in one solid color, trimmed and upscaled to print size. */
export async function paintMask(mask: Buffer, hex: string, printWidth = 3600) {
  const colored = await recolor(mask, hex);
  const trimmed = await sharp(colored).trim({ threshold: 1 }).toBuffer();
  const meta = await sharp(trimmed).metadata();
  const scale = printWidth / Math.max(meta.width ?? 1, meta.height ?? 1);
  return sharp(trimmed).resize({ width: Math.round((meta.width ?? 1) * scale), kernel: "lanczos3" }).png().toBuffer();
}

const relLum = (r: number, g: number, b: number) => {
  const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

/**
 * Makes sure every ink shows on the garment: any color with too little contrast against the
 * fabric (WCAG ratio under `minRatio`) is swapped for `swapHex`; colors that already show are kept.
 */
export async function ensureContrast(png: Buffer, fabricHex: string, swapHex: string, minRatio = 2.6) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [fr, fg, fb] = [1, 3, 5].map((i) => parseInt(fabricHex.slice(i, i + 2), 16));
  const [sr, sg, sb] = [1, 3, 5].map((i) => parseInt(swapHex.slice(i, i + 2), 16));
  const fl = relLum(fr, fg, fb);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 10) continue;
    const l = relLum(data[i], data[i + 1], data[i + 2]);
    const ratio = (Math.max(l, fl) + 0.05) / (Math.min(l, fl) + 0.05);
    if (ratio < minRatio) { data[i] = sr; data[i + 1] = sg; data[i + 2] = sb; }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

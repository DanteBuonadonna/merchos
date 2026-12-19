// Downloads the marketing-site product photos at build time and saves them as WebP in public/site.
// Fail-soft: a missing photo never breaks the build (the page shows the grey backdrop instead).
import { readFile, access, mkdir } from "fs/promises";
import sharp from "sharp";

const list = JSON.parse(await readFile(new URL("./site-images.json", import.meta.url), "utf8"));
await mkdir("public/site", { recursive: true });
for (const [name, url] of Object.entries(list)) {
  const out = `public/site/${name}.webp`;
  try { await access(out); continue; } catch { /* not downloaded yet */ }
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    await sharp(Buffer.from(await r.arrayBuffer())).resize({ width: 1200 }).webp({ quality: 82 }).toFile(out);
    console.log(`site image: ${name}`);
  } catch (e) {
    console.warn(`site image ${name} skipped: ${e.message}`);
  }
}

import { randomUUID } from "crypto";
import sharp from "sharp";
import { NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";

export const maxDuration = 60;
const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Public: the business asks for changes from its proposal page, with notes and up to 5 images
 * (their logo, photos, examples). Images are re-encoded to PNG, which also strips anything unsafe.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = admin();
  const { data: prop } = await db.from("proposals").select("agency_id, prospect_id").eq("token", token).maybeSingle();
  if (!prop) return NextResponse.json({ error: "This link isn't valid" }, { status: 404 });
  const { count } = await db.from("change_requests").select("id", { count: "exact", head: true }).eq("prospect_id", prop.prospect_id).eq("status", "open");
  if ((count ?? 0) >= 10) return NextResponse.json({ error: "We already have your requests and are working on them" }, { status: 429 });

  const form = await req.formData();
  const notes = String(form.get("notes") ?? "").trim().slice(0, 4000);
  const name = String(form.get("name") ?? "").trim().slice(0, 120) || null;
  if (notes.length < 3) return NextResponse.json({ error: "Tell us what you'd like changed" }, { status: 400 });
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_FILES);

  const paths: string[] = [];
  for (const f of files) {
    if (f.size > MAX_BYTES) return NextResponse.json({ error: `${f.name} is over 10 MB` }, { status: 400 });
    if (!/^image\/(png|jpeg|webp|heic|heif|gif)$/.test(f.type)) return NextResponse.json({ error: `${f.name}: please upload PNG, JPG or WebP images` }, { status: 400 });
    let png: Buffer;
    try {
      png = await sharp(Buffer.from(await f.arrayBuffer())).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).png().toBuffer();
    } catch {
      return NextResponse.json({ error: `${f.name} couldn't be read as an image` }, { status: 400 });
    }
    const path = `${prop.agency_id}/${prop.prospect_id}/uploads/${randomUUID()}.png`;
    await db.storage.from("assets").upload(path, png, { contentType: "image/png" });
    paths.push(path);
  }
  await db.from("change_requests").insert({ agency_id: prop.agency_id, prospect_id: prop.prospect_id, source: "customer", name, notes, files: paths });
  return NextResponse.json({ ok: true });
}

import sharp from "sharp";
import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { reviseArt, ART_KINDS, type ArtKind } from "@/lib/core/art";

export const maxDuration = 300;

/** Makes a new version of one artwork from instructions plus reference images (customer uploads or new files). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const db = admin();
  const { data: p } = await db.from("prospects").select("*").eq("id", id).eq("agency_id", agency.id).single();
  if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const form = await req.formData();
  const kind = String(form.get("kind")) as ArtKind;
  const instructions = String(form.get("instructions") ?? "").trim().slice(0, 2000);
  if (!ART_KINDS.includes(kind)) return NextResponse.json({ error: "Pick an artwork" }, { status: 400 });
  if (instructions.length < 3) return NextResponse.json({ error: "Describe the change" }, { status: 400 });

  const refs: { data: Buffer; mime: string }[] = [];
  // Files the customer already uploaded (only this business's own uploads).
  for (const path of form.getAll("paths").map(String).slice(0, 4)) {
    if (!path.startsWith(`${agency.id}/${id}/uploads/`)) continue;
    const { data } = await db.storage.from("assets").download(path);
    if (data) refs.push({ data: Buffer.from(await data.arrayBuffer()), mime: "image/png" });
  }
  // New files attached here; saved too, so they can be reused.
  for (const f of form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4)) {
    try {
      const png = await sharp(Buffer.from(await f.arrayBuffer())).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).png().toBuffer();
      refs.push({ data: png, mime: "image/png" });
    } catch {
      return NextResponse.json({ error: `${f.name} couldn't be read as an image` }, { status: 400 });
    }
  }
  try {
    const path = await reviseArt(agency, p, kind, instructions, refs.slice(0, 4));
    return NextResponse.json({ url: `${env.supabaseUrl}/storage/v1/object/public/assets/${path}` });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

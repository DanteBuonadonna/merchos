import sharp from "sharp";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";

/** The lead mockup as a PNG from this site, so the phone's share sheet can attach it to a DM. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const { data: d } = await admin().from("designs").select("mockup_urls, prospect:prospects!inner(agency_id, business:businesses(name))")
    .eq("prospect_id", id).eq("prospect.agency_id", agency.id).neq("status", "qa_failed").order("created_at").limit(2);
  // Prefer the full-front design (the second one) when there is one: it shows the art best at phone size.
  const pick = d?.[1] ?? d?.[0];
  const url = pick?.mockup_urls?.[0];
  if (!url) return new Response("No mockup yet", { status: 404 });
  const r = await fetch(url);
  if (!r.ok) return new Response("Mockup unavailable", { status: 502 });
  const png = await sharp(Buffer.from(await r.arrayBuffer())).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "private, max-age=3600" } });
}

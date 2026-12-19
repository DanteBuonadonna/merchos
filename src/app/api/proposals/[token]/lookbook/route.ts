import { admin } from "@/lib/supabase/admin";
import { buildPdf } from "@/lib/core/lookbook";

export const maxDuration = 60;

/** Public: the customer can download the lookbook from their proposal page. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: prop } = await admin().from("proposals").select("prospect_id").eq("token", token).maybeSingle();
  if (!prop) return new Response("Not found", { status: 404 });
  const { bytes, filename } = await buildPdf(prop.prospect_id);
  return new Response(new Uint8Array(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${filename}"` },
  });
}

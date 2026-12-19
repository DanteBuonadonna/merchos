import { requireAgency } from "@/lib/session";
import { buildPdf, buildZip } from "@/lib/core/lookbook";

export const maxDuration = 60;

/** ?format=zip gives artwork + mockup PNGs; ?format=pdf gives the lookbook. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const format = new URL(req.url).searchParams.get("format") === "pdf" ? "pdf" : "zip";
  try {
    const { bytes, filename } = format === "pdf" ? await buildPdf(id, agency.id) : await buildZip(id, agency.id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type": format === "pdf" ? "application/pdf" : "application/zip",
        "content-disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e) {
    return new Response((e as Error).message, { status: 404 });
  }
}

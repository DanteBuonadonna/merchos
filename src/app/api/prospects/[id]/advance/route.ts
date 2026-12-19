import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { advance } from "@/lib/core/pipeline";

export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  try {
    const prepOnly = new URL(req.url).searchParams.get("prep") === "1";
    return NextResponse.json({ stage: await advance(agency, id, { prepOnly }) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

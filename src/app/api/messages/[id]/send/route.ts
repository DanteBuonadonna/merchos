import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { sendMessage } from "@/lib/core/outreach";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const body = await req.json();
  try {
    return NextResponse.json(await sendMessage(agency, id, { subject: String(body.subject), body: String(body.body), to: String(body.to) }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

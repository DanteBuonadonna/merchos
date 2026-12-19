import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { discover } from "@/lib/core/discover";

export const maxDuration = 60;

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  try {
    return NextResponse.json(await discover(agency.id, id));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

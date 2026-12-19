import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { submitOvernight, collectOvernight } from "@/lib/core/overnight";

export const maxDuration = 300;

/** POST queues the campaign's artwork as a half-price overnight batch. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  try {
    return NextResponse.json({ batch: await submitOvernight(agency, id) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

/** GET checks the batch and, once it's done, saves the images for the normal run to pick up. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  try {
    return NextResponse.json({ batch: await collectOvernight(agency, id) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

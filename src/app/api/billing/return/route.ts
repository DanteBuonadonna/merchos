import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { fulfilCheckout } from "@/lib/billing";
import { env } from "@/lib/env";

/** Stripe sends the studio here after paying; the plan or credits are saved right away instead of waiting on the webhook. */
export async function GET(req: Request) {
  const { agency } = await requireAgency();
  const id = new URL(req.url).searchParams.get("session_id") ?? "";
  const back = `${env.appUrl}/dashboard/billing`;
  try {
    const { stripe } = await import("@/lib/adapters/stripe");
    const s = await stripe().checkout.sessions.retrieve(id);
    if ((s.metadata?.agency_id ?? s.client_reference_id) !== agency.id) return NextResponse.redirect(back, 303);
    const item = await fulfilCheckout(id);
    return NextResponse.redirect(`${back}?done=${item ?? "1"}`, 303);
  } catch (e) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent((e as Error).message.slice(0, 200))}`, 303);
  }
}

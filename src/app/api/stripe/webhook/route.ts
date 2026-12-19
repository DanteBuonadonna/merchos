import { NextResponse } from "next/server";
import { stripe } from "@/lib/adapters/stripe";
import { env } from "@/lib/env";
import { onInvoicePaid } from "@/lib/core/orders";

// Stripe calls this when an invoice is paid. The signature check stops anyone else from faking it.
export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  const raw = await req.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(raw, sig ?? "", env.stripeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  if (event.type === "invoice.paid") {
    const inv = event.data.object as { id: string };
    await onInvoicePaid(inv.id);
  }
  return NextResponse.json({ received: true });
}

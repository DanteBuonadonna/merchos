import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/adapters/stripe";
import { env } from "@/lib/env";
import { admin } from "@/lib/supabase/admin";
import { onInvoicePaid } from "@/lib/core/orders";

/**
 * Stripe calls this when an invoice is paid, on our account or on a studio's connected account.
 * The signature check (against either endpoint's secret) stops anyone else from faking it.
 */
export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature") ?? "";
  const raw = await req.text();
  let event: Stripe.Event | null = null;
  for (const secret of [env.stripeWebhookSecret, env.stripeConnectWebhookSecret].filter(Boolean)) {
    try { event = stripe().webhooks.constructEvent(raw, sig, secret); break; } catch { /* try the other secret */ }
  }
  if (!event) return NextResponse.json({ error: "Bad signature" }, { status: 400 });

  if (event.type === "invoice.paid") {
    await onInvoicePaid((event.data.object as { id: string }).id);
  } else if (event.type === "account.updated") {
    const a = event.data.object as Stripe.Account;
    await admin().from("agencies").update({ stripe_charges_enabled: !!a.charges_enabled }).eq("stripe_account_id", a.id);
  }
  return NextResponse.json({ received: true });
}

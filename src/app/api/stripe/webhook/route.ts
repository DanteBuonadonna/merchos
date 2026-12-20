import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/adapters/stripe";
import { env } from "@/lib/env";
import { admin } from "@/lib/supabase/admin";
import { onInvoicePaid } from "@/lib/core/orders";
import { fulfilCheckout, onPlanInvoice, syncSubscription } from "@/lib/billing";

/**
 * Stripe calls this for paid invoices (merch orders on studio accounts, MerchOS plans on ours), finished
 * checkouts, and plan changes.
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

  const platform = !event.account; // events from a studio's own Stripe account are never MerchOS plan events
  if (event.type === "invoice.paid") {
    const id = (event.data.object as { id: string }).id;
    if (!(platform && (await onPlanInvoice(id)))) await onInvoicePaid(id);
  } else if (platform && event.type === "checkout.session.completed") {
    await fulfilCheckout((event.data.object as Stripe.Checkout.Session).id);
  } else if (platform && (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted")) {
    await syncSubscription(event.data.object as Stripe.Subscription);
  } else if (event.type === "account.updated") {
    const a = event.data.object as Stripe.Account;
    await admin().from("agencies").update({ stripe_charges_enabled: !!a.charges_enabled }).eq("stripe_account_id", a.id);
  }
  return NextResponse.json({ received: true });
}

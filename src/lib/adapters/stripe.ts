import Stripe from "stripe";
import { env } from "@/lib/env";

export function stripe() {
  if (!env.stripeSecret) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(env.stripeSecret);
}

/**
 * Creates and finalizes an invoice; returns the hosted payment page.
 * With `account`, the invoice lives on the studio's own Stripe account (Connect), so the money goes
 * straight to them; the platform can keep `feeCents` of it.
 */
export async function createInvoice(o: {
  customerName: string; customerEmail: string; orderId: string;
  lines: { description: string; amountCents: number }[];
  account?: string | null; feeCents?: number;
}) {
  const s = stripe();
  const on = o.account ? { stripeAccount: o.account } : {};
  const customer = await s.customers.create({ name: o.customerName, email: o.customerEmail, metadata: { order_id: o.orderId } }, { ...on, idempotencyKey: `cus-${o.orderId}` });
  const invoice = await s.invoices.create(
    {
      customer: customer.id, collection_method: "send_invoice", days_until_due: 7, auto_advance: false, metadata: { order_id: o.orderId },
      ...(o.account && o.feeCents ? { application_fee_amount: o.feeCents } : {}),
    },
    { ...on, idempotencyKey: `inv-${o.orderId}` },
  );
  for (const [i, l] of o.lines.entries()) {
    await s.invoiceItems.create(
      { customer: customer.id, invoice: invoice.id, amount: l.amountCents, currency: "usd", description: l.description },
      { ...on, idempotencyKey: `item-${o.orderId}-${i}` },
    );
  }
  const final = await s.invoices.finalizeInvoice(invoice.id!, {}, on);
  return { id: final.id!, url: final.hosted_invoice_url ?? "" };
}

/** Starts (or resumes) Stripe's own sign-up for a studio's account; returns the page to send them to. */
export async function connectLink(o: { accountId?: string | null; email?: string | null; returnUrl: string; refreshUrl: string }) {
  const s = stripe();
  const id = o.accountId ?? (await s.accounts.create({ type: "standard", email: o.email ?? undefined })).id;
  const link = await s.accountLinks.create({ account: id, type: "account_onboarding", return_url: o.returnUrl, refresh_url: o.refreshUrl });
  return { accountId: id, url: link.url };
}

export async function accountStatus(accountId: string) {
  const a = await stripe().accounts.retrieve(accountId);
  return { chargesEnabled: !!a.charges_enabled, detailsSubmitted: !!a.details_submitted };
}

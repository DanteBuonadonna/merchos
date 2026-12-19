import Stripe from "stripe";
import { env } from "@/lib/env";

export function stripe() {
  if (!env.stripeSecret) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(env.stripeSecret);
}

/** Creates and finalizes an invoice; returns the hosted payment page. */
export async function createInvoice(o: {
  customerName: string; customerEmail: string; orderId: string;
  lines: { description: string; amountCents: number }[];
}) {
  const s = stripe();
  const customer = await s.customers.create({ name: o.customerName, email: o.customerEmail, metadata: { order_id: o.orderId } });
  const invoice = await s.invoices.create(
    { customer: customer.id, collection_method: "send_invoice", days_until_due: 7, auto_advance: false, metadata: { order_id: o.orderId } },
    { idempotencyKey: `inv-${o.orderId}` },
  );
  for (const [i, l] of o.lines.entries()) {
    await s.invoiceItems.create(
      { customer: customer.id, invoice: invoice.id, amount: l.amountCents, currency: "usd", description: l.description },
      { idempotencyKey: `item-${o.orderId}-${i}` },
    );
  }
  const final = await s.invoices.finalizeInvoice(invoice.id!);
  return { id: final.id!, url: final.hosted_invoice_url ?? "" };
}

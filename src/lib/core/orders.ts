import { admin } from "@/lib/supabase/admin";
import { createInvoice } from "@/lib/adapters/stripe";
import { Printify } from "@/lib/adapters/printify";
import { readSecret } from "@/lib/crypto";
import { env, flags, TERMS_VERSION } from "@/lib/env";
import { pricingOf, priceFor, minOrder } from "@/lib/core/quote";

export type AcceptInput = {
  token: string;
  items: { designId: string; variantId: number; qty: number }[];
  ship: { first_name: string; last_name: string; email: string; phone?: string; address1: string; address2?: string; city: string; region: string; zip: string; country: string };
  signerName: string;
  agreeTerms: boolean;
  logoAuthorized: boolean;
  /** Ordering again from a proposal that already has an order. */
  reorder?: boolean;
  ip?: string;
};

/** Customer accepts the proposal: records the signed agreement and issues the invoice. */
export async function acceptProposal(input: AcceptInput) {
  const db = admin();
  const { data: prop } = await db.from("proposals").select("*, agency:agencies(*)").eq("token", input.token).single();
  if (!prop) throw new Error("Proposal not found");
  const reorder = !!input.reorder && ["accepted", "paid"].includes(prop.status);
  if (prop.status !== "open" && !reorder) throw new Error("This proposal was already accepted");
  const { data: previous } = reorder
    ? await db.from("orders").select("id").eq("proposal_id", prop.id).order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  if (!input.agreeTerms || !input.logoAuthorized) throw new Error("Please accept the terms and confirm you may use the branding");
  if (!input.signerName.trim()) throw new Error("Type your name to sign");

  const { data: designs } = await db.from("designs").select("*, template:product_templates(label, price_overrides)").eq("prospect_id", prop.prospect_id).neq("status", "qa_failed");
  const byId = new Map((designs ?? []).map((d) => [d.id, d]));
  const lines = input.items.filter((i) => i.qty > 0).map((i) => {
    const d = byId.get(i.designId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const v = d?.variants.find((x: any) => x.id === i.variantId);
    if (!d || !v) throw new Error("A selected item is no longer available");
    return { d, v, qty: Math.min(Math.floor(i.qty), 5000) };
  });
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const pricing = pricingOf(prop.agency);
  if (totalQty < minOrder(pricing)) throw new Error(`Minimum order is ${minOrder(pricing)} pieces`);
  const priced = lines.map((l) => ({ ...l, unit: priceFor(Number(l.d.unit_cost), pricing, totalQty, l.d.template?.price_overrides) }));
  const subtotal = priced.reduce((s, l) => s + l.unit * l.qty, 0);

  const { data: order, error } = await db.from("orders").insert({
    agency_id: prop.agency_id, proposal_id: prop.id,
    items: priced.map((l) => ({ design_id: l.d.id, product_id: l.d.printify_product_id, variant_id: l.v.id, title: `${l.d.template.label} · ${l.v.title}`, qty: l.qty, unit_price: l.unit })),
    ship_to: input.ship, subtotal, signer_name: input.signerName.trim(), signer_email: input.ship.email,
    signer_ip: input.ip ?? null, terms_version: TERMS_VERSION, logo_authorized: true, status: "invoiced", reorder_of: previous?.id ?? null,
  }).select("id").single();
  if (error) throw error;

  await db.from("designs").update({ status: "approved_by_customer" }).in("id", priced.map((l) => l.d.id));
  if (!reorder) {
    await db.from("proposals").update({ status: "accepted" }).eq("id", prop.id);
    await db.from("prospects").update({ stage: "accepted" }).eq("id", prop.prospect_id);
  }

  if (!flags.createInvoices) return { orderId: order.id, invoiceUrl: null as string | null, subtotal };
  // Studios on Stripe Connect are paid straight into their own account; otherwise the platform account invoices.
  const account = prop.agency.stripe_account_id && prop.agency.stripe_charges_enabled ? prop.agency.stripe_account_id : null;
  const inv = await createInvoice({
    customerName: `${input.ship.first_name} ${input.ship.last_name}`, customerEmail: input.ship.email, orderId: order.id,
    lines: priced.map((l) => ({ description: `${l.d.template.label} · ${l.v.title} × ${l.qty}`, amountCents: Math.round(l.unit * l.qty * 100) })),
    account, feeCents: account ? Math.round(subtotal * env.platformFee * 100) : 0,
  });
  await db.from("orders").update({ stripe_invoice_id: inv.id, invoice_url: inv.url }).eq("id", order.id);
  return { orderId: order.id, invoiceUrl: inv.url, subtotal };
}

/** Called by the Stripe webhook once the invoice is paid. Never runs twice for one order. */
export async function onInvoicePaid(invoiceId: string) {
  const db = admin();
  const { data: claimed } = await db.from("orders").update({ status: "paid" }).eq("stripe_invoice_id", invoiceId).eq("status", "invoiced").select("*, agency:agencies(*)");
  const order = claimed?.[0];
  if (!order) return { skipped: true };
  await db.from("proposals").update({ status: "paid" }).eq("id", order.proposal_id);
  if (!flags.placeOrders) return { placed: false };

  const token = await readSecret(order.agency_id, "printify_token");
  if (!token || !order.agency.printify_shop_id) {
    await db.from("orders").update({ status: "issue" }).eq("id", order.id);
    return { placed: false };
  }
  const pf = new Printify(token);
  const s = order.ship_to;
  const pfOrder = await pf.createOrder(order.agency.printify_shop_id, {
    externalId: order.id,
    label: `Order ${order.id.slice(0, 8)}`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    lineItems: order.items.map((i: any) => ({ product_id: i.product_id, variant_id: i.variant_id, quantity: i.qty })),
    address: s,
  });
  await pf.sendToProduction(order.agency.printify_shop_id, pfOrder.id);
  await db.from("orders").update({ status: "submitted", printify_order_id: pfOrder.id }).eq("id", order.id);
  return { placed: true };
}


const PRINTIFY_STATUS: Record<string, string> = {
  "pending": "submitted", "on-hold": "submitted", "sending-to-production": "in_production", "in-production": "in_production",
  "partially-fulfilled": "shipped", "fulfilled": "shipped", "canceled": "cancelled", "has-issues": "issue",
};

/**
 * Pulls production status and tracking numbers from Printify for a studio's open orders.
 * Checks each order at most every 20 minutes, so opening the Orders page stays fast.
 */
export async function refreshOrders(agencyId: string, shopId: string | null) {
  if (!shopId) return;
  const db = admin();
  const since = new Date(Date.now() - 20 * 60_000).toISOString();
  const { data: open } = await db.from("orders").select("id, printify_order_id, status, status_checked_at")
    .eq("agency_id", agencyId).not("printify_order_id", "is", null).in("status", ["submitted", "in_production", "shipped", "issue"])
    .or(`status_checked_at.is.null,status_checked_at.lt.${since}`).limit(10);
  if (!open?.length) return;
  const token = await readSecret(agencyId, "printify_token");
  if (!token) return;
  const pf = new Printify(token);
  await Promise.all(open.map(async (o) => {
    try {
      const r = await pf.order(shopId, o.printify_order_id!);
      const tracking = (r.shipments ?? []).map((s) => ({ carrier: s.carrier, number: s.number, url: s.url, delivered: !!s.delivered_at }));
      const delivered = tracking.length > 0 && tracking.every((t) => t.delivered);
      await db.from("orders").update({
        status: delivered ? "delivered" : PRINTIFY_STATUS[r.status] ?? o.status,
        tracking, status_checked_at: new Date().toISOString(),
      }).eq("id", o.id);
    } catch {
      await db.from("orders").update({ status_checked_at: new Date().toISOString() }).eq("id", o.id);
    }
  }));
}

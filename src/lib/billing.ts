import type Stripe from "stripe";
import { stripe } from "@/lib/adapters/stripe";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { PLANS, TOPUP } from "@/lib/credits";
import type { Agency } from "@/lib/session";

export type PlanKey = (typeof PLANS)[number]["key"];
const PRODUCT = "merchos_plans";
const lookup = (k: PlanKey) => `merchos_${k}_monthly`;
const TOPUP_KEY = "merchos_topup_500";

/** Plan prices live in Stripe under fixed lookup keys; they're made the first time anyone checks out. */
export async function ensurePrices() {
  const s = stripe();
  const keys = [...PLANS.map((p) => lookup(p.key)), TOPUP_KEY];
  const { data } = await s.prices.list({ lookup_keys: keys, active: true, limit: 10 });
  const have = new Map(data.map((p) => [p.lookup_key, p]));
  let product = data[0]?.product as string | undefined;
  if (!product) {
    const found = await s.products.search({ query: `metadata['merchos']:'${PRODUCT}'` }).catch(() => ({ data: [] as Stripe.Product[] }));
    product = found.data[0]?.id ?? (await s.products.create({ name: "MerchOS", metadata: { merchos: PRODUCT } }, { idempotencyKey: "merchos-product" })).id;
  }
  for (const p of PLANS) {
    if (have.has(lookup(p.key))) continue;
    have.set(lookup(p.key), await s.prices.create({
      product, currency: "usd", unit_amount: p.price * 100, recurring: { interval: "month" }, lookup_key: lookup(p.key),
      nickname: `${p.name}: ${p.credits} credits a month`, metadata: { plan: p.key, credits: String(p.credits) },
    }, { idempotencyKey: `price-${lookup(p.key)}` }));
  }
  if (!have.has(TOPUP_KEY)) {
    have.set(TOPUP_KEY, await s.prices.create({
      product, currency: "usd", unit_amount: TOPUP.price * 100, lookup_key: TOPUP_KEY,
      nickname: `${TOPUP.credits} extra credits`, metadata: { topup: String(TOPUP.credits) },
    }, { idempotencyKey: `price-${TOPUP_KEY}` }));
  }
  return { product, price: (k: string) => have.get(k)!, planPrice: (k: PlanKey) => have.get(lookup(k))!, topup: () => have.get(TOPUP_KEY)! };
}

const planOfPrice = (p?: Stripe.Price | null): PlanKey | null => (p?.metadata?.plan as PlanKey) ?? (PLANS.find((x) => p?.lookup_key === lookup(x.key))?.key ?? null);

async function ensureCustomer(agency: Agency & { stripe_customer_id?: string | null }, email: string) {
  if (agency.stripe_customer_id) return agency.stripe_customer_id;
  const c = await stripe().customers.create({ name: agency.name, email, metadata: { agency_id: agency.id } }, { idempotencyKey: `agency-cus-${agency.id}` });
  await admin().from("agencies").update({ stripe_customer_id: c.id }).eq("id", agency.id);
  return c.id;
}

/** Adds credits once per Stripe payment: the ref (session or invoice id) makes a repeat a no-op. */
async function grant(agencyId: string, delta: number, reason: string, ref: string) {
  const { error } = await admin().from("credit_ledger").insert({ agency_id: agencyId, delta, reason, ref });
  if (error && !/duplicate key/.test(error.message)) throw new Error(error.message);
}

/** Starts Stripe Checkout for a plan or a top-up and returns its URL. */
export async function checkoutUrl(agency: Agency & { stripe_customer_id?: string | null; stripe_subscription_id?: string | null; plan_status?: string | null }, email: string, item: PlanKey | "topup") {
  const prices = await ensurePrices();
  const customer = await ensureCustomer(agency, email);
  const back = `${env.appUrl}/dashboard/billing`;
  const common = {
    customer, client_reference_id: agency.id, allow_promotion_codes: true,
    success_url: `${env.appUrl}/api/billing/return?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${back}?canceled=1`,
    metadata: { agency_id: agency.id, item },
  };
  if (item === "topup") {
    const s = await stripe().checkout.sessions.create({ ...common, mode: "payment", line_items: [{ price: prices.topup().id, quantity: 1 }], invoice_creation: { enabled: true } });
    return s.url!;
  }
  if (agency.stripe_subscription_id && agency.plan_status && !["canceled", "incomplete_expired"].includes(agency.plan_status)) {
    throw new Error("You already have a plan: use Manage plan to switch or cancel it");
  }
  const s = await stripe().checkout.sessions.create({
    ...common, mode: "subscription", line_items: [{ price: prices.planPrice(item).id, quantity: 1 }],
    subscription_data: { metadata: { agency_id: agency.id } },
  });
  return s.url!;
}

/** Copies the subscription's state onto the studio. */
export async function syncSubscription(sub: Stripe.Subscription) {
  const item = sub.items.data[0];
  const plan = planOfPrice(item?.price);
  const end = item?.current_period_end;
  const upd = {
    stripe_subscription_id: sub.id, plan_status: sub.status, plan_cancels: !!sub.cancel_at_period_end || !!sub.cancel_at,
    plan_renews_at: end ? new Date(end * 1000).toISOString() : null,
    ...(plan && sub.status !== "canceled" ? { plan } : {}), ...(sub.status === "canceled" ? { plan: "free" } : {}),
  };
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  await admin().from("agencies").update(upd).eq("stripe_customer_id", customer);
}

/** Called after Checkout (from the return page and the webhook): saves the plan or adds bought credits. */
export async function fulfilCheckout(sessionId: string) {
  const s = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
  const agencyId = s.metadata?.agency_id ?? s.client_reference_id;
  if (!agencyId || s.status !== "complete") return null;
  if (s.mode === "payment" && s.payment_status === "paid") await grant(agencyId, TOPUP.credits, "purchase", s.id);
  if (s.mode === "subscription" && s.subscription && typeof s.subscription !== "string") {
    await syncSubscription(s.subscription);
    // The first month's credits come with the first paid invoice; add them now so the studio doesn't wait on the webhook.
    const inv = typeof s.invoice === "string" ? s.invoice : s.invoice?.id ?? (s.subscription.latest_invoice as string | null);
    if (inv) await onPlanInvoice(inv);
  }
  return s.metadata?.item ?? null;
}

/** A paid plan invoice (first month or a renewal) adds that month's credits. Returns false if it wasn't a plan invoice. */
export async function onPlanInvoice(invoiceId: string) {
  const inv = await stripe().invoices.retrieve(invoiceId);
  const subRef = inv.parent?.subscription_details?.subscription;
  if (!subRef) return false;
  if (inv.status !== "paid" || !["subscription_create", "subscription_cycle"].includes(inv.billing_reason ?? "")) return true;
  const sub = await stripe().subscriptions.retrieve(typeof subRef === "string" ? subRef : subRef.id);
  await syncSubscription(sub);
  const plan = PLANS.find((p) => p.key === planOfPrice(sub.items.data[0]?.price));
  const customer = typeof inv.customer === "string" ? inv.customer : inv.customer?.id;
  const { data: a } = await admin().from("agencies").select("id").eq("stripe_customer_id", customer ?? "").maybeSingle();
  const agencyId = a?.id ?? sub.metadata?.agency_id;
  if (plan && agencyId) await grant(agencyId, plan.credits, "plan", inv.id);
  return true;
}

/** Stripe's own page for changing plan, card, invoices or cancelling. */
export async function portalUrl(agency: Agency & { stripe_customer_id?: string | null }) {
  if (!agency.stripe_customer_id) throw new Error("No plan yet");
  const s = stripe();
  const prices = await ensurePrices();
  const configs = await s.billingPortal.configurations.list({ is_default: false, active: true, limit: 20 });
  let config = configs.data.find((c) => c.metadata?.merchos === "v1")?.id;
  if (!config) {
    config = (await s.billingPortal.configurations.create({
      business_profile: { headline: "MerchOS plan and billing", privacy_policy_url: `${env.appUrl}/privacy`, terms_of_service_url: `${env.appUrl}/terms` },
      features: {
        customer_update: { enabled: true, allowed_updates: ["email", "address", "name"] },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
        subscription_update: {
          enabled: true, default_allowed_updates: ["price"], proration_behavior: "none",
          products: [{ product: prices.product, prices: PLANS.map((p) => prices.planPrice(p.key).id) }],
        },
      },
      metadata: { merchos: "v1" },
    })).id;
  }
  const p = await s.billingPortal.sessions.create({ customer: agency.stripe_customer_id, configuration: config, return_url: `${env.appUrl}/dashboard/billing` });
  return p.url;
}

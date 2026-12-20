import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { creditBalance, PLANS, TOPUP, TRIAL_CREDITS } from "@/lib/credits";
import { stripe } from "@/lib/adapters/stripe";
import { syncSubscription } from "@/lib/billing";

const REASON: Record<string, string> = { plan: "Monthly plan credits", trial: "Free trial", design: "Designed a business", redo: "Redid artwork", grant: "Credits added", purchase: "Credits bought", refund: "Refund" };

const DONE: Record<string, string> = { topup: `${TOPUP.credits} credits added. Thanks!`, starter: "You're on Starter. This month's credits are in.", growth: "You're on Growth. This month's credits are in.", pro: "You're on Pro. This month's credits are in." };

export default async function Billing({ searchParams }: { searchParams: Promise<{ done?: string; error?: string; canceled?: string }> }) {
  const sp = await searchParams;
  const { agency: signedIn } = await requireAgency();
  let agency = signedIn;
  if (agency.stripe_subscription_id) {
    // Read the plan straight from Stripe so a switch or cancel made on Stripe's page shows here right away.
    try {
      await syncSubscription(await stripe().subscriptions.retrieve(agency.stripe_subscription_id));
      const { data } = await admin().from("agencies").select("*").eq("id", agency.id).single();
      if (data) agency = data;
    } catch { /* show what we have */ }
  }
  const live = !!agency.stripe_subscription_id && !!agency.plan_status && !["canceled", "incomplete_expired"].includes(agency.plan_status);
  const current = live ? PLANS.find((p) => p.key === agency.plan) : undefined;
  const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "");
  const db = admin();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ balance, used }, { data: ledger }, { data: month }] = await Promise.all([
    creditBalance(agency.id),
    db.from("credit_ledger").select("id, delta, reason, created_at, prospect:prospects(business:businesses(name))").eq("agency_id", agency.id).order("created_at", { ascending: false }).limit(25),
    db.from("credit_ledger").select("delta").eq("agency_id", agency.id).lt("delta", 0).gte("created_at", monthStart),
  ]);
  const thisMonth = -(month ?? []).reduce((s, r) => s + r.delta, 0);

  return (
    <div className="grid gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">Credits</h1>
        <p className="hint max-w-2xl">One credit covers one business from start to finish: finding it, reading its site, two original artworks, every product mockup, the proposal page and the message. Businesses that get skipped never use a credit.</p>
      </header>

      {sp.done && <p role="status" className="rounded-md border border-ok/30 bg-ok/5 px-4 py-3 text-sm">{DONE[sp.done] ?? "Payment received."}</p>}
      {sp.error && <p role="alert" className="rounded-md border border-warn/30 bg-warn/5 px-4 py-3 text-sm">Checkout didn&apos;t open: {sp.error}</p>}
      {sp.canceled && <p className="rounded-md border border-line px-4 py-3 text-sm text-ink-2">Checkout canceled. Nothing was charged.</p>}

      {(live || agency.stripe_customer_id) && (
        <section className="panel flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="grid gap-1">
            <span className="font-semibold">{current ? `${current.name} plan, $${current.price} a month` : "No active plan"}</span>
            <span className="text-sm text-ink-2">
              {agency.plan_status === "past_due" ? "Your last payment didn't go through. Update your card to keep your plan."
                : current && agency.plan_cancels ? `Ends ${date(agency.plan_renews_at)}. Your credits stay usable after that.`
                : current ? `${current.credits.toLocaleString()} credits added on ${date(agency.plan_renews_at)}. Unused credits carry over.`
                : "Pick a plan below or buy credits as you need them."}
            </span>
          </div>
          <form action="/api/billing/portal" method="post"><button className="btn-ink">Manage plan</button></form>
        </section>
      )}

      <section className="panel grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[["Available", agency.credits_unlimited ? "Unlimited" : balance.toLocaleString()], ["Used this month", thisMonth.toLocaleString()], ["Used in total", used.toLocaleString()]].map(([k, v]) => (
          <div key={k} className="grid gap-1 p-5"><span className="text-sm text-ink-2">{k}</span><span className="figure text-3xl">{v}</span></div>
        ))}
      </section>

      <section className="grid gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="h-section">Plans</h2>
          <span className="text-sm text-ink-3">Every new account starts with {TRIAL_CREDITS} free. Skipped businesses never use a credit.</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.key} className={`panel grid gap-4 p-5 ${current?.key === p.key ? "border-ink" : ""}`}>
              <div className="flex items-baseline justify-between"><span className="font-semibold">{p.name}</span>{current?.key === p.key && <span className="pill">Current</span>}</div>
              <div><span className="figure text-4xl">${p.price}</span><span className="text-sm text-ink-3"> a month</span></div>
              <ul className="grid gap-1.5 text-sm text-ink-2">
                <li>{p.credits.toLocaleString()} credits a month</li>
                <li>{((p.price / p.credits) * 100).toFixed(1)}¢ per designed business</li>
                <li>Unlimited campaigns and products</li>
              </ul>
              {current?.key === p.key ? <span className="btn-ghost pointer-events-none opacity-60">Your plan</span>
                : live ? <form action="/api/billing/portal" method="post"><button className="btn-ghost w-full">Switch to {p.name}</button></form>
                : <form action="/api/billing/checkout" method="post"><input type="hidden" name="item" value={p.key} /><button className={`${p.key === "growth" ? "btn-ink" : "btn-ghost"} w-full`}>Choose {p.name}</button></form>}
            </div>
          ))}
        </div>
        <div className="panel flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="grid gap-1">
            <span className="font-semibold">Need more this month?</span>
            <span className="text-sm text-ink-2">{TOPUP.credits} extra credits for ${TOPUP.price}, one time. They never expire.</span>
          </div>
          <form action="/api/billing/checkout" method="post"><input type="hidden" name="item" value="topup" /><button className="btn-ghost">Buy {TOPUP.credits} credits</button></form>
        </div>
        <p className="text-sm text-ink-3">Payments are handled by Stripe. Cancel any time from Manage plan; you keep what&apos;s left of your credits.</p>
      </section>

      <section className="grid gap-3">
        <h2 className="h-section">History</h2>
        <div className="panel overflow-x-auto">
          {ledger?.length ? (
            <table className="table-run">
              <tbody>
                {ledger.map((l) => (
                  <tr key={l.id}>
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    <td>{REASON[l.reason] ?? l.reason}{(l.prospect as any)?.business?.name && <span className="text-ink-3">: {(l.prospect as any).business.name}</span>}</td>
                    <td className={`figure text-right ${l.delta > 0 ? "text-ok" : ""}`}>{l.delta > 0 ? `+${l.delta}` : l.delta}</td>
                    <td className="w-24 text-right text-ink-3">{new Date(l.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="p-5 hint">Nothing used yet.</p>}
        </div>
      </section>
    </div>
  );
}

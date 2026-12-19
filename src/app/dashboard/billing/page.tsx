import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { creditBalance, PLANS, TOPUP, TRIAL_CREDITS } from "@/lib/credits";

const REASON: Record<string, string> = { trial: "Free trial", design: "Designed a business", redo: "Redid artwork", grant: "Credits added", purchase: "Credits bought", refund: "Refund" };

export default async function Billing() {
  const { agency } = await requireAgency();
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
            <div key={p.key} className={`panel grid gap-4 p-5 ${agency.plan === p.key ? "border-ink" : ""}`}>
              <div className="flex items-baseline justify-between"><span className="font-semibold">{p.name}</span>{agency.plan === p.key && <span className="pill">Current</span>}</div>
              <div><span className="figure text-4xl">${p.price}</span><span className="text-sm text-ink-3"> a month</span></div>
              <ul className="grid gap-1.5 text-sm text-ink-2">
                <li>{p.credits.toLocaleString()} credits a month</li>
                <li>{((p.price / p.credits) * 100).toFixed(1)}¢ per designed business</li>
                <li>Unlimited campaigns and products</li>
              </ul>
              <button disabled className="btn-ghost">Choose {p.name}</button>
            </div>
          ))}
        </div>
        <p className="text-sm text-ink-3">Extra credits: {TOPUP.credits} for ${TOPUP.price}. Checkout opens once payments are connected.</p>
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

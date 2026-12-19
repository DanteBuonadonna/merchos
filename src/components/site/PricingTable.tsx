import Link from "next/link";
import { PLANS, TOPUP, TRIAL_CREDITS } from "@/lib/credits";

const PERKS = ["Finds and filters businesses for you", "Two original artworks per business", "Mockups on every product you offer", "Proposal page, messages and lookbook PDF", "Change requests and AI edits", "Payments straight into your Stripe"];

export default function PricingTable() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 lg:grid-cols-3">
        {PLANS.map((p, i) => (
          <div key={p.key} data-reveal style={{ transitionDelay: `${i * 80}ms` }}
            className={`relative grid content-start gap-5 rounded-xl border p-6 ${i === 1 ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
            {i === 1 && <span className="absolute -top-3 left-6 rounded-full bg-cyan px-3 py-1 text-xs font-semibold text-white">Most popular</span>}
            <div className="flex items-baseline justify-between">
              <span className="display text-3xl">{p.name}</span>
              <span className={`text-sm ${i === 1 ? "text-white/60" : "text-ink-3"}`}>{p.credits.toLocaleString()} businesses / mo</span>
            </div>
            <div className="flex items-end gap-1"><span className="display text-6xl">${p.price}</span><span className={`pb-2 text-sm ${i === 1 ? "text-white/60" : "text-ink-3"}`}>/month</span></div>
            <p className={`text-sm ${i === 1 ? "text-white/70" : "text-ink-2"}`}>{((p.price / p.credits) * 100).toFixed(1)}¢ per business designed. Skipped businesses are free.</p>
            <Link href="/login?start=1" className={i === 1 ? "btn-primary" : "btn-ink"}>Start with {TRIAL_CREDITS} free</Link>
            <ul className={`grid gap-2 text-sm ${i === 1 ? "text-white/80" : "text-ink-2"}`}>
              {PERKS.map((x) => (
                <li key={x} className="flex gap-2"><svg width="16" height="16" viewBox="0 0 16 16" className="mt-0.5 shrink-0 text-cyan" aria-hidden><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" /></svg>{x}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-center text-sm text-ink-2">Every plan: {TRIAL_CREDITS} businesses free to start, no card. Need more? {TOPUP.credits} extra for ${TOPUP.price}. MerchOS keeps 2% of orders your customers pay through it; you keep the rest.</p>
    </div>
  );
}

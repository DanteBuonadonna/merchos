import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { flags } from "@/lib/env";
import { creditBalance } from "@/lib/credits";
import Logo from "@/components/Logo";
import Nav from "@/components/Nav";
import TourCard from "@/components/TourCard";
import { tourStops } from "@/lib/tour";
import { Suspense } from "react";

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const { agency } = await requireAgency();
  const live = [flags.sendEmail && "email", flags.createInvoices && "invoices", flags.placeOrders && "orders"].filter(Boolean);
  const db = admin();
  const [{ balance, used }, { count: ready }, { data: exCampaign }, { data: exProspect }, { count: changes }] = await Promise.all([
    creditBalance(agency.id),
    db.from("prospects").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("stage", "drafted"),
    db.from("campaigns").select("id").eq("agency_id", agency.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("prospects").select("id").eq("agency_id", agency.id).in("stage", ["drafted", "sent", "replied", "accepted", "paid"]).limit(1).maybeSingle(),
    db.from("change_requests").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("status", "open"),
  ]);
  const stops = tourStops({ campaignId: exCampaign?.id, prospectId: exProspect?.id });

  return (
    <div className="min-h-screen md:grid md:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 z-10 flex flex-col gap-4 border-b border-line bg-white px-3 py-3 md:h-screen md:border-r md:border-b-0 md:px-4 md:py-5">
        <div className="flex items-center justify-between px-2">
          <Link href="/dashboard" aria-label="MerchOS home"><Logo /></Link>
          <span className="text-xs text-ink-3 md:hidden">{agency.name}</span>
        </div>
        <Nav counts={{ Outreach: ready ?? 0, Designs: changes ?? 0 }} />
        <div className="mt-auto hidden gap-3 md:grid">
          <Link href="/dashboard/welcome" className={`rounded-md px-3 py-2 text-sm font-medium ${agency.onboarded ? "text-ink-3 hover:text-ink" : "bg-cyan-wash text-cyan-deep"}`}>
            {agency.onboarded ? "Setup guide and tour" : "Finish setting up"}
          </Link>
          <Link href="/dashboard/billing" className="grid gap-1 rounded-md border border-line p-3 hover:border-ink-3">
            <span className="text-xs text-ink-3">Credits</span>
            <span className="figure text-lg leading-none">{agency.credits_unlimited ? "Unlimited" : balance}</span>
            <span className="text-xs text-ink-3">{used} used so far</span>
          </Link>
          <div className="flex items-center gap-2 px-1 text-xs text-ink-2">
            <span className={`size-2 rounded-full ${live.length ? "bg-ok" : "bg-warn"}`} />
            {live.length ? `Live: ${live.join(", ")}` : "Test mode: nothing is sent or charged"}
          </div>
          <div className="truncate px-1 text-xs text-ink-3">{agency.name}</div>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-[1180px] px-4 py-6 pb-56 md:px-10 md:py-10 md:pb-10">{children}</main>
      <Suspense><TourCard stops={stops} /></Suspense>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import RunBar from "@/components/RunBar";
import { money } from "@/lib/core/quote";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ tour?: string }> }) {
  const { agency } = await requireAgency();
  // New accounts start in the setup guide (unless they're on the tour).
  if (!agency.onboarded && !(await searchParams).tour) redirect("/dashboard/welcome");
  const db = admin();
  const [{ data: campaigns }, { data: prospects }, { data: orders }, { count: templates }, { data: requests }] = await Promise.all([
    db.from("campaigns").select("*").eq("agency_id", agency.id).order("created_at", { ascending: false }),
    db.from("prospects").select("campaign_id, stage").eq("agency_id", agency.id),
    db.from("orders").select("subtotal, status").eq("agency_id", agency.id),
    db.from("product_templates").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("active", true),
    db.from("change_requests").select("id, prospect_id, notes, prospect:prospects(business:businesses(name))").eq("agency_id", agency.id).eq("status", "open").order("created_at"),
  ]);
  const all = (prospects ?? []).map((p) => p.stage);
  const revenue = (orders ?? []).filter((o) => o.status === "paid" || o.status === "in_production" || o.status === "shipped").reduce((s, o) => s + Number(o.subtotal), 0);
  const missing = [!agency.printify_shop_id && "connect Printify", !templates && "add a product", !agency.postal_address && "add your business address"].filter(Boolean);

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="h-page">Campaigns</h1>
          <p className="hint">{all.filter((s) => s !== "skipped").length} businesses in the pipeline · {money(revenue)} paid orders</p>
        </div>
        <Link href="/dashboard/campaigns/new" className="btn-primary">New campaign</Link>
      </header>

      {!!missing.length && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-warn p-4">
          <p className="text-sm">Before your first run: {missing.join(", ")}.</p>
          <Link href="/dashboard/settings" className="btn-ghost btn-sm">Open settings</Link>
        </div>
      )}

      {!!requests?.length && (
        <section className="panel grid gap-3 border-l-4 border-l-warn p-4">
          <h2 className="h-section">{requests.length} change {requests.length === 1 ? "request" : "requests"} from businesses</h2>
          <ul className="grid gap-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-3 text-sm">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                <span><span className="font-semibold">{(r.prospect as any)?.business?.name}</span> <span className="text-ink-2">{r.notes.slice(0, 90)}{r.notes.length > 90 ? "…" : ""}</span></span>
                <Link href={`/dashboard/prospects/${r.prospect_id}#changes`} className="btn-ghost btn-sm">Open</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!all.length && <RunBar stages={all} />}

      <section className="panel overflow-x-auto">
        {campaigns?.length ? (
          <table className="table-run min-w-[680px]">
            <thead><tr><th>Campaign</th><th className="w-[30%]">Progress</th><th>Ready to contact</th><th>Signed</th><th /></tr></thead>
            <tbody>
              {campaigns.map((c) => {
                const ps = (prospects ?? []).filter((p) => p.campaign_id === c.id).map((p) => p.stage);
                const active = ps.filter((s) => s !== "skipped");
                return (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/dashboard/campaigns/${c.id}`} className="font-semibold hover:text-cyan-deep">{c.name}</Link>
                      <div className="text-xs text-ink-3">{active.length} businesses · {ps.length - active.length} skipped</div>
                    </td>
                    <td><RunBar stages={active} compact /></td>
                    <td className="figure">{ps.filter((s) => s === "drafted").length}</td>
                    <td className="figure">{ps.filter((s) => ["accepted", "paid"].includes(s)).length}</td>
                    <td className="text-right"><Link href={`/dashboard/campaigns/${c.id}`} className="btn-ghost btn-sm">Open</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="grid justify-items-start gap-3 p-8">
            <h2 className="h-section">Start with one kind of business in one town</h2>
            <p className="hint max-w-md">For example bars in Ocean City, NJ. MerchOS finds the ones doing well, designs merch with their branding and writes the message for you.</p>
            <Link href="/dashboard/campaigns/new" className="btn-primary">New campaign</Link>
          </div>
        )}
      </section>
    </div>
  );
}

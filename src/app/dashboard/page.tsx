import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";

export default async function Dashboard() {
  const { agency } = await requireAgency();
  const db = admin();
  const [{ data: campaigns }, { data: prospects }, { data: usage }, { data: orders }, { count: templates }] = await Promise.all([
    db.from("campaigns").select("*").eq("agency_id", agency.id).order("created_at", { ascending: false }),
    db.from("prospects").select("campaign_id, stage").eq("agency_id", agency.id),
    db.from("usage_events").select("cost_usd").eq("agency_id", agency.id),
    db.from("orders").select("subtotal, status").eq("agency_id", agency.id),
    db.from("product_templates").select("id", { count: "exact", head: true }).eq("agency_id", agency.id),
  ]);
  const count = (stage: string[]) => (prospects ?? []).filter((p) => stage.includes(p.stage)).length;
  const spend = (usage ?? []).reduce((s, u) => s + Number(u.cost_usd), 0);
  const revenue = (orders ?? []).filter((o) => o.status !== "invoiced").reduce((s, o) => s + Number(o.subtotal), 0);
  const stats = [
    ["Prospects", count(["found", "enriched", "analyzed", "designed", "drafted", "sent", "replied", "accepted", "paid"])],
    ["Proposals ready", count(["drafted"])],
    ["Emails sent", count(["sent", "replied", "accepted", "paid"])],
    ["Accepted", count(["accepted", "paid"])],
    ["Paid revenue", `$${revenue.toFixed(0)}`],
    ["API spend", `$${spend.toFixed(2)}`],
  ];
  const setupNeeded = !agency.printify_shop_id || !templates || !agency.postal_address;

  return (
    <div className="grid gap-6">
      {setupNeeded && (
        <div className="card border-amber-300 bg-amber-50">
          <b>Finish setup first.</b> Connect Printify, add at least one product, and add your business address.{" "}
          <Link href="/dashboard/settings" className="font-semibold underline">Go to Settings</Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {stats.map(([k, v]) => (
          <div key={k} className="card p-4"><div className="text-xs text-neutral-500">{k}</div><div className="text-2xl font-extrabold">{v}</div></div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Campaigns</h1>
        <Link href="/dashboard/campaigns/new" className="btn-primary">New campaign</Link>
      </div>
      <div className="grid gap-3">
        {(campaigns ?? []).map((c) => {
          const ps = (prospects ?? []).filter((p) => p.campaign_id === c.id);
          return (
            <Link key={c.id} href={`/dashboard/campaigns/${c.id}`} className="card flex flex-wrap items-center gap-4 hover:border-[var(--brand)]">
              <div className="min-w-0 flex-1"><div className="font-bold">{c.name}</div><div className="text-sm text-neutral-500">{c.industry} · {c.location}</div></div>
              <span className="pill">{ps.filter((p) => p.stage !== "skipped").length} prospects</span>
              <span className="pill">{ps.filter((p) => p.stage === "drafted").length} ready to send</span>
            </Link>
          );
        })}
        {!campaigns?.length && <p className="text-neutral-500">No campaigns yet. Start with one industry in one area, for example &quot;bars&quot; in &quot;Ocean City, NJ&quot;.</p>}
      </div>
    </div>
  );
}

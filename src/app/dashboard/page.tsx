import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { money } from "@/lib/core/quote";
import { town } from "@/lib/ui";
import RunBar from "@/components/RunBar";

const greeting = () => {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/New_York" }));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

/** Home: the day at a glance and what to do next. */
export default async function Home({ searchParams }: { searchParams: Promise<{ tour?: string }> }) {
  const { agency } = await requireAgency();
  // New accounts start in the setup guide (unless they're on the tour).
  if (!agency.onboarded && !(await searchParams).tour) redirect("/dashboard/welcome");
  const db = admin();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ data: prospects }, { data: proposals }, { data: orders }, { data: requests }, { data: campaigns }, { data: recent }] = await Promise.all([
    db.from("prospects").select("id, stage, error, campaign_id, brand").eq("agency_id", agency.id),
    db.from("proposals").select("view_count, last_viewed_at, prospect:prospects(id, business:businesses(name))").eq("agency_id", agency.id).gt("view_count", 0).order("last_viewed_at", { ascending: false }).limit(5),
    db.from("orders").select("subtotal, status, created_at").eq("agency_id", agency.id),
    db.from("change_requests").select("id, prospect_id, notes, prospect:prospects(business:businesses(name))").eq("agency_id", agency.id).eq("status", "open").order("created_at"),
    db.from("campaigns").select("id, name, art_batch, created_at").eq("agency_id", agency.id).order("created_at", { ascending: false }).limit(4),
    db.from("prospects").select("id, business:businesses(name, address)").eq("agency_id", agency.id).in("stage", ["drafted", "sent", "replied", "accepted", "paid"]).order("created_at", { ascending: false }).limit(6),
  ]);
  const ids = (recent ?? []).map((r) => r.id);
  const { data: mocks } = ids.length
    ? await db.from("designs").select("prospect_id, look, mockup_urls").in("prospect_id", ids).neq("status", "qa_failed").order("created_at")
    : { data: [] };
  const thumb = (id: string) => {
    const ds = (mocks ?? []).filter((d) => d.prospect_id === id && d.mockup_urls?.[0]);
    return (ds.find((d) => d.look === "full_front") ?? ds[0])?.mockup_urls[0] as string | undefined;
  };

  const ps = prospects ?? [];
  const active = ps.filter((p) => p.stage !== "skipped");
  const ready = ps.filter((p) => p.stage === "drafted").length;
  const errors = ps.filter((p) => p.error).length;
  const paidStatuses = ["paid", "submitted", "in_production", "shipped", "delivered"];
  const paidMonth = (orders ?? []).filter((o) => paidStatuses.includes(o.status) && o.created_at >= monthStart).reduce((s, o) => s + Number(o.subtotal), 0);
  const awaiting = (orders ?? []).filter((o) => o.status === "invoiced").length;
  const opened = (proposals ?? []).length;
  const batchesBack = (campaigns ?? []).filter((c) => c.art_batch?.collected && ps.some((p) => p.campaign_id === c.id && p.stage === "analyzed"));
  const batchesOut = (campaigns ?? []).filter((c) => c.art_batch && !c.art_batch.collected && !/FAILED|CANCELLED|EXPIRED/.test(c.art_batch.state ?? ""));

  const todo = [
    ...(requests ?? []).map((r) => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      key: r.id, tone: "bg-warn", title: `${(r.prospect as any)?.business?.name} asked for changes`, body: r.notes.slice(0, 110), href: `/dashboard/prospects/${r.prospect_id}#changes`, cta: "Review",
    })),
    ready ? { key: "ready", tone: "bg-warn", title: `${ready} ${ready === 1 ? "business is" : "businesses are"} ready to contact`, body: "Messages are written. Copy, open, send.", href: "/dashboard/outreach", cta: "Open outreach" } : null,
    ...batchesBack.map((c) => ({ key: c.id, tone: "bg-cyan", title: `Overnight artwork is back for ${c.name}`, body: "Finish the designs; the artwork is already paid for.", href: `/dashboard/campaigns/${c.id}`, cta: "Finish" })),
    ...batchesOut.map((c) => ({ key: `out-${c.id}`, tone: "bg-ink-3", title: `${c.name}: artwork is being drawn overnight`, body: "Nothing to do yet. It usually comes back within the hour.", href: `/dashboard/campaigns/${c.id}`, cta: "View" })),
    errors ? { key: "errors", tone: "bg-bad", title: `${errors} ${errors === 1 ? "business needs" : "businesses need"} attention`, body: "Something stopped partway. Open the campaign to see why.", href: "/dashboard/campaigns", cta: "Look" } : null,
    awaiting ? { key: "awaiting", tone: "bg-ink-3", title: `${awaiting} ${awaiting === 1 ? "order is" : "orders are"} waiting for payment`, body: "Invoices are sent. Production starts when they pay.", href: "/dashboard/orders", cta: "Orders" } : null,
  ].filter(Boolean) as { key: string; tone: string; title: string; body: string; href: string; cta: string }[];

  const first = (agency.sender_name ?? "").split(" ")[0];
  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <p className="text-sm text-ink-3">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" })}</p>
          <h1 className="h-page">{greeting()}{first ? `, ${first}` : ""}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/outreach" className="btn-ghost">Outreach{ready ? ` (${ready})` : ""}</Link>
          <Link href="/dashboard/campaigns/new" className="btn-primary">New campaign</Link>
        </div>
      </header>

      <section className="panel grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x">
        {[
          { label: "In the pipeline", value: String(active.length), href: "/dashboard/campaigns" },
          { label: "Ready to contact", value: String(ready), href: "/dashboard/outreach" },
          { label: "Proposals opened", value: String(opened), href: "/dashboard/outreach" },
          { label: "Paid this month", value: money(paidMonth).replace(".00", ""), href: "/dashboard/orders" },
        ].map((k) => (
          <Link key={k.label} href={k.href} className="group grid gap-1 p-5 transition-colors hover:bg-steel/60">
            <span className="text-sm text-ink-2">{k.label}</span>
            <span className="figure text-5xl leading-none">{k.value}</span>
            <span className="text-xs text-ink-3 opacity-0 transition-opacity group-hover:opacity-100">Open</span>
          </Link>
        ))}
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[1.3fr_1fr]">
        <section className="grid gap-3">
          <h2 className="h-section">Do next</h2>
          {todo.length ? (
            <ul className="panel divide-y divide-line">
              {todo.map((t) => (
                <li key={t.key} className="flex items-center gap-4 p-4">
                  <span className={`size-2.5 shrink-0 rounded-full ${t.tone}`} />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <span className="font-semibold">{t.title}</span>
                    <span className="truncate text-sm text-ink-2">{t.body}</span>
                  </div>
                  <Link href={t.href} className="btn-ghost btn-sm shrink-0">{t.cta}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="panel grid justify-items-start gap-3 p-6">
              <p className="font-semibold">You&apos;re all caught up</p>
              <p className="hint">Start a campaign to fill the pipeline. 50 businesses take about half an hour.</p>
              <Link href="/dashboard/campaigns/new" className="btn-primary btn-sm">New campaign</Link>
            </div>
          )}
        </section>

        <section className="grid gap-3">
          <h2 className="h-section">Opened their proposal</h2>
          <div className="panel">
            {proposals?.length ? (
              <ul className="divide-y divide-line">
                {proposals.map((p, i) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const pr = p.prospect as any;
                  return (
                    <li key={i}>
                      <Link href={`/dashboard/prospects/${pr?.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-steel/60">
                        <span className="flex items-center gap-2.5 font-medium"><span className="size-2 rounded-full bg-ok" />{pr?.business?.name}</span>
                        <span className="text-sm text-ink-3">{p.view_count}× · {new Date(p.last_viewed_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="p-5 hint">Nobody yet. Opens show up here the moment a business clicks their link.</p>}
          </div>
        </section>
      </div>

      {!!recent?.length && (
        <section className="grid gap-3">
          <div className="flex items-baseline justify-between"><h2 className="h-section">Latest work</h2><Link href="/dashboard/outreach" className="text-sm font-medium text-cyan-deep hover:underline">All ready to send</Link></div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {recent.map((r) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const b = r.business as any;
              const img = thumb(r.id);
              return (
                <Link key={r.id} href={`/dashboard/prospects/${r.id}`} className="group grid gap-2">
                  <div className="overflow-hidden rounded-lg border border-line bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img ? <img src={img} alt={`Merch for ${b.name}`} className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" /> : <div className="aspect-square" />}
                  </div>
                  <span className="truncate text-sm font-semibold">{b.name}</span>
                  <span className="-mt-2 truncate text-xs text-ink-3">{town(b.address)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="grid gap-3">
        <div className="flex items-baseline justify-between"><h2 className="h-section">Campaigns</h2><Link href="/dashboard/campaigns" className="text-sm font-medium text-cyan-deep hover:underline">All campaigns</Link></div>
        {campaigns?.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {campaigns.map((c) => {
              const cs = ps.filter((p) => p.campaign_id === c.id && p.stage !== "skipped").map((p) => p.stage);
              return (
                <Link key={c.id} href={`/dashboard/campaigns/${c.id}`} className="panel grid gap-3 p-4 transition-colors hover:border-ink-3">
                  <div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{c.name}</span><span className="text-sm text-ink-3">{cs.length} businesses</span></div>
                  <RunBar stages={cs} compact />
                </Link>
              );
            })}
          </div>
        ) : <p className="hint">No campaigns yet.</p>}
      </section>
    </div>
  );
}

import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { town } from "@/lib/ui";

const STAGES_WITH_ART = ["art_ready", "designed", "drafted", "sent", "won"];

/** Every brand you've designed for, in one place. Pick one to revise its logo artwork and rebuild the mockups. */
export default async function Designs({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const { q = "", show = "all" } = await searchParams;
  const { agency } = await requireAgency();
  const db = admin();

  const [{ data: art }, { data: open }] = await Promise.all([
    db.from("assets").select("prospect_id, kind, storage_path, created_at").eq("agency_id", agency.id).in("kind", ["mark_light", "feature_light"]).order("created_at", { ascending: false }).limit(2000),
    db.from("change_requests").select("prospect_id").eq("agency_id", agency.id).eq("status", "open"),
  ]);
  const requests = new Map<string, number>();
  for (const r of open ?? []) requests.set(r.prospect_id, (requests.get(r.prospect_id) ?? 0) + 1);

  type Art = { mark?: string; feature?: string; at: string };
  const artBy = new Map<string, Art>();
  for (const a of art ?? []) {
    const cur: Art = artBy.get(a.prospect_id) ?? { at: a.created_at };
    if (a.kind === "mark_light" && !cur.mark) cur.mark = a.storage_path;
    if (a.kind === "feature_light" && !cur.feature) cur.feature = a.storage_path;
    artBy.set(a.prospect_id, cur);
  }
  const ids = [...new Set([...artBy.keys(), ...requests.keys()])];
  const { data: prospects } = ids.length
    ? await db.from("prospects").select("id, stage, brand, business:businesses(name, address)").eq("agency_id", agency.id).in("id", ids)
    : { data: [] };

  const term = q.trim().toLowerCase();
  const rows = (prospects ?? [])
    .map((p) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const b = (Array.isArray(p.business) ? p.business[0] : p.business) as any;
      return { id: p.id, stage: p.stage, name: b?.name ?? "Untitled", address: b?.address ?? "", art: artBy.get(p.id), requests: requests.get(p.id) ?? 0, pending: !!Object.keys(p.brand?.candidates ?? {}).length };
    })
    .filter((r) => !term || r.name.toLowerCase().includes(term))
    .filter((r) => show !== "changes" || r.requests > 0 || r.pending)
    .sort((a, b) => b.requests - a.requests || Number(b.pending) - Number(a.pending) || (b.art?.at ?? "").localeCompare(a.art?.at ?? ""));
  const needing = (prospects ?? []).filter((p) => requests.get(p.id) || Object.keys(p.brand?.candidates ?? {}).length).length;
  const url = (path?: string) => (path ? `${env.supabaseUrl}/storage/v1/object/public/assets/${path}` : "");

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="h-page">Designs</h1>
          <p className="hint max-w-2xl">Pick a brand to revise its artwork. Describe the change or upload their logo, compare versions, then rebuild the mockups.</p>
        </div>
        <form className="flex gap-2" action="/dashboard/designs">
          {show !== "all" && <input type="hidden" name="show" value={show} />}
          <input name="q" defaultValue={q} placeholder="Search businesses" className="input w-60" aria-label="Search businesses" />
          <button className="btn">Search</button>
        </form>
      </header>

      <nav className="flex gap-2 text-sm" aria-label="Filter">
        {[["all", `All (${prospects?.length ?? 0})`], ["changes", `Needs changes (${needing})`]].map(([key, label]) => (
          <Link key={key} href={`/dashboard/designs?show=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            aria-current={show === key ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${show === key ? "border-ink bg-ink text-white" : "border-line text-ink-2 hover:border-ink-3"}`}>{label}</Link>
        ))}
      </nav>

      {rows.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/dashboard/prospects/${r.id}#changes`} className="panel group grid gap-3 p-3 transition-colors hover:border-ink-3">
                <div className="grid grid-cols-2 gap-2">
                  {[r.art?.mark, r.art?.feature].map((path, i) => (
                    <div key={i} className="grid aspect-square place-items-center overflow-hidden rounded-md border border-line bg-white p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {path ? <img src={url(path)} alt={`${r.name} ${i ? "feature graphic" : "chest mark"}`} className="max-h-full max-w-full object-contain" loading="lazy" /> : <span className="text-xs text-ink-3">No art yet</span>}
                    </div>
                  ))}
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="grid min-w-0">
                    <span className="truncate font-semibold group-hover:text-cyan-deep">{r.name}</span>
                    <span className="text-xs text-ink-3">{town(r.address)}</span>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-1 text-xs">
                    {r.requests > 0 && <span className="rounded-full bg-warn/10 px-2 py-0.5 font-medium text-warn">{r.requests} change request{r.requests > 1 ? "s" : ""}</span>}
                    {r.pending && <span className="rounded-full bg-cyan-wash px-2 py-0.5 font-medium text-cyan-deep">New version to review</span>}
                    <span className="font-medium text-cyan-deep">Edit</span>
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel grid justify-items-start gap-3 p-6">
          <p className="font-semibold">{term || show === "changes" ? "Nothing matches." : "No designs yet."}</p>
          <p className="hint">{term || show === "changes" ? "Try another name, or show all brands." : "Run a campaign and every business it designs for shows up here."}</p>
          <Link href={term || show === "changes" ? "/dashboard/designs" : "/dashboard/campaigns"} className="btn">{term || show === "changes" ? "Show all" : "Go to campaigns"}</Link>
        </div>
      )}
    </div>
  );
}

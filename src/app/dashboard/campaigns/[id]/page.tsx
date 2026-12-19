import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { campaignSpend } from "@/lib/usage";
import { redoArtwork } from "@/lib/core/reset";
import { MAX_BATCH } from "@/lib/core/discover";
import { channelsFor } from "@/lib/core/contact";
import { town } from "@/lib/ui";
import RunPanel from "@/components/RunPanel";
import RunBar from "@/components/RunBar";
import StageDot from "@/components/StageDot";
import SubmitButton from "@/components/SubmitButton";

const DONE = ["drafted", "sent", "replied", "accepted", "paid", "lost"];

export default async function Campaign({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const db = admin();
  const { data: c } = await db.from("campaigns").select("*").eq("id", id).eq("agency_id", agency.id).single();
  if (!c) notFound();
  const { data: ps } = await db
    .from("prospects")
    .select("id, stage, skip_reason, error, contacted_via, business:businesses(name, address, rating, review_count, email, contact_url, instagram, facebook, phone)")
    .eq("campaign_id", id)
    .order("created_at");
  const spend = await campaignSpend(agency.id, id);

  async function redoAll() {
    "use server";
    const { agency } = await requireAgency();
    const { data } = await admin().from("prospects").select("id").eq("campaign_id", id).eq("agency_id", agency.id);
    await redoArtwork(agency.id, (data ?? []).map((r) => r.id));
    revalidatePath(`/dashboard/campaigns/${id}`);
  }
  const active = (ps ?? []).filter((p) => p.stage !== "skipped");
  const skipped = (ps ?? []).filter((p) => p.stage === "skipped");

  return (
    <div className="grid gap-6">
      <header className="grid gap-3">
        <Link href="/dashboard/campaigns" className="text-sm text-ink-2 hover:text-ink">Campaigns</Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <h1 className="h-page">{c.name}</h1>
            <p className="hint">{c.industry} in {c.location} · rated {c.min_rating}+ with {c.min_reviews} to {c.max_reviews} reviews · ${spend.toFixed(2)} of ${Number(c.spend_cap_usd).toFixed(0)} spending cap used</p>
          </div>
          {!!active.length && <form action={redoAll}><SubmitButton className="btn-ghost btn-sm" pending="Clearing artwork" done="Cleared. Run the batch again">Redo all artwork</SubmitButton></form>}
        </div>
      </header>

      <RunBar stages={active.map((p) => p.stage)} />
      <RunPanel campaignId={id} maxBatch={MAX_BATCH} hasProspects={!!ps?.length} batch={c.art_batch ?? null}
        prospectIds={active.filter((p) => !DONE.includes(p.stage)).map((p) => p.id)} />

      {!!active.length && (
        <section className="panel overflow-x-auto">
          <table className="table-run min-w-[720px]">
            <thead><tr><th>Business</th><th>Google</th><th>How to reach</th><th>Status</th><th /></tr></thead>
            <tbody>
              {active.map((p) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const b = p.business as any;
                const ch = channelsFor(b);
                return (
                  <tr key={p.id}>
                    <td><Link href={`/dashboard/prospects/${p.id}`} className="font-semibold hover:text-cyan-deep">{b.name}</Link><div className="text-xs text-ink-3">{town(b.address)}</div></td>
                    <td className="figure text-sm">{b.rating ?? "–"} <span className="font-normal text-ink-3">({b.review_count ?? 0})</span></td>
                    <td className="text-sm text-ink-2">{ch.filter((x) => x.key !== "phone").map((x) => x.label.replace(" message", "").replace(" DM", "")).join(", ") || "Phone only"}</td>
                    <td>
                      <StageDot stage={p.stage} error={p.error} />
                      {p.error && <div className="mt-1 max-w-xs text-xs text-bad">{p.error}</div>}
                    </td>
                    <td className="text-right"><Link className="btn-ghost btn-sm" href={`/dashboard/prospects/${p.id}`}>Open</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {!!skipped.length && (
        <details className="panel group">
          <summary className="cursor-pointer list-none px-5 py-4 text-sm font-medium text-ink-2 hover:text-ink">
            {skipped.length} skipped, no credits used <span className="text-ink-3 group-open:hidden">· show</span>
          </summary>
          <table className="table-run">
            <tbody>
              {skipped.map((p) => (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                <tr key={p.id}><td><Link href={`/dashboard/prospects/${p.id}`} className="font-medium hover:text-cyan-deep">{(p.business as any).name}</Link></td><td className="text-ink-2">{p.skip_reason}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

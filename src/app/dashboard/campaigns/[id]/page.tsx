import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { campaignSpend } from "@/lib/usage";
import RunPanel from "@/components/RunPanel";
import SubmitButton from "@/components/SubmitButton";
import { redoArtwork } from "@/lib/core/reset";
import { revalidatePath } from "next/cache";

const STAGE_LABEL: Record<string, string> = {
  found: "Found", enriched: "Site read", analyzed: "Making artwork", art_ready: "Artwork ready", designed: "Designed", drafted: "Ready to send",
  sent: "Sent", replied: "Replied", accepted: "Accepted", paid: "Paid", skipped: "Skipped", lost: "Lost",
};

export default async function Campaign({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const db = admin();
  const { data: c } = await db.from("campaigns").select("*").eq("id", id).eq("agency_id", agency.id).single();
  if (!c) notFound();
  const { data: ps } = await db
    .from("prospects")
    .select("id, stage, skip_reason, error, business:businesses(name, rating, review_count, email, website)")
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">{c.name}</h1>
          <p className="text-neutral-500">{c.industry} · {c.location} · rating {c.min_rating}+ · {c.min_reviews} to {c.max_reviews} reviews</p>
        </div>
        <div className="flex items-center gap-2">
          <form action={redoAll}><SubmitButton pending="Clearing old artwork…" done="Cleared. Click Design and draft">Redo all artwork</SubmitButton></form>
          <span className="pill">Spent ${spend.toFixed(2)} of ${Number(c.spend_cap_usd).toFixed(0)} cap</span>
        </div>
      </div>
      <RunPanel campaignId={id} prospectIds={active.filter((p) => !["drafted", "sent", "replied", "accepted", "paid"].includes(p.stage)).map((p) => p.id)} hasProspects={!!ps?.length} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-neutral-500"><tr>{["Business", "Rating", "Email", "Stage", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {active.map((p) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const b = p.business as any;
              return (
                <tr key={p.id} className="border-t border-neutral-100">
                  <td className="px-4 py-3 font-semibold">{b.name}</td>
                  <td className="px-4 py-3">{b.rating} ({b.review_count})</td>
                  <td className="px-4 py-3">{b.email ?? <span className="text-neutral-400">none found</span>}</td>
                  <td className="px-4 py-3"><span className="pill">{STAGE_LABEL[p.stage] ?? p.stage}</span>{p.error && <div className="mt-1 max-w-xs text-xs text-red-600">{p.error}</div>}</td>
                  <td className="px-4 py-3 text-right"><Link className="font-semibold text-[var(--brand)]" href={`/dashboard/prospects/${p.id}`}>Open</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!!skipped.length && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">{skipped.length} skipped businesses</summary>
          <ul className="mt-3 grid gap-1 text-sm">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {skipped.map((p) => <li key={p.id}><b>{(p.business as any).name}</b>: {p.skip_reason}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

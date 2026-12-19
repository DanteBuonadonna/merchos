import { notFound } from "next/navigation";
import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { money } from "@/lib/core/quote";
import EmailEditor from "@/components/EmailEditor";
import { lookByKey } from "@/lib/catalog";
import SubmitButton from "@/components/SubmitButton";
import { redoArtwork } from "@/lib/core/reset";
import { revalidatePath } from "next/cache";

export default async function Prospect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const db = admin();
  const { data: p } = await db.from("prospects").select("*, business:businesses(*)").eq("id", id).eq("agency_id", agency.id).single();
  if (!p) notFound();
  const [{ data: designs }, { data: prop }, { data: msg }, { data: art }] = await Promise.all([
    db.from("designs").select("*, template:product_templates(label)").eq("prospect_id", id).order("created_at"),
    db.from("proposals").select("*").eq("prospect_id", id).maybeSingle(),
    db.from("outreach_messages").select("*").eq("prospect_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("assets").select("kind, storage_path").eq("prospect_id", id).in("kind", ["mark_light", "feature_light"]),
  ]);
  const artUrl = (path: string) => `${env.supabaseUrl}/storage/v1/object/public/assets/${path}`;
  const ART_LABEL: Record<string, string> = { mark_light: "Chest mark", feature_light: "Feature graphic", mark_dark: "Chest mark, dark garments", feature_dark: "Feature graphic, dark garments" };
  const warnings: Record<string, string> = p.brand?.art_warnings ?? {};
  const b = p.business;
  const brand = p.brand ?? {};

  async function designAnyway() {
    "use server";
    await admin().from("prospects").update({ stage: "enriched", skip_reason: null, qualified: null, brand: { ...(p.brand ?? {}), force_design: true } }).eq("id", id).eq("agency_id", agency.id);
    revalidatePath(`/dashboard/prospects/${id}`);
  }

  async function redo() {
    "use server";
    await redoArtwork(agency.id, [id]);
    revalidatePath(`/dashboard/prospects/${id}`);
  }

  async function doNotContact() {
    "use server";
    await admin().from("businesses").update({ do_not_contact: true }).eq("id", b.id).eq("agency_id", agency.id);
    await admin().from("prospects").update({ stage: "lost" }).eq("id", id);
  }

  return (
    <div className="grid gap-6">
      <Link href={`/dashboard/campaigns/${p.campaign_id}`} className="text-sm font-semibold text-[var(--brand)]">← Back to campaign</Link>
      <div className="card grid gap-2">
        <h1 className="text-2xl font-extrabold">{b.name}</h1>
        <p className="text-neutral-600">{b.address}</p>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="pill">{b.rating} stars · {b.review_count} reviews</span>
          {b.website && <a className="pill underline" href={b.website} target="_blank">Website</a>}
          {b.email && <span className="pill">{b.email}</span>}
          {b.instagram && <a className="pill underline" href={b.instagram} target="_blank">Instagram</a>}
          {b.facebook && <a className="pill underline" href={b.facebook} target="_blank">Facebook</a>}
          {b.contact_url && <a className="pill underline" href={b.contact_url} target="_blank">Contact form</a>}
          {b.phone && <span className="pill">{b.phone}</span>}
          {b.do_not_contact && <span className="pill bg-red-100 text-red-700">Do not contact</span>}
        </div>
        {brand.vibe && <p className="text-sm"><b>Brand:</b> {brand.vibe}. <b>Customers:</b> {brand.audience}</p>}
        {p.skip_reason && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-amber-700">
            <span>Skipped: {p.skip_reason}</span>
            {p.skip_reason.startsWith("No way to reach") && (
              <form action={designAnyway}><SubmitButton pending="Queuing…" done="Queued. Run Design and draft on the campaign">Design anyway (I&apos;ll walk in or call)</SubmitButton></form>
            )}
          </div>
        )}
        {p.error && <p className="text-sm text-red-600">Last error: {p.error}</p>}
      </div>

      {!!art?.length && (
        <section className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold">Artwork</h2>
            <form action={redo}><SubmitButton pending="Clearing…" done="Cleared. Run Design and draft on the campaign">Redo artwork</SubmitButton></form>
          </div>
          <div className="grid grid-cols-2 gap-3 md:max-w-2xl">
            {["mark_light", "feature_light"].map((k) => {
              const a = art.find((x) => x.kind === k);
              if (!a) return null;
              return (
                <figure key={k} className="card p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={artUrl(a.storage_path)} alt={ART_LABEL[k]} className={`aspect-square w-full rounded-xl object-contain p-3 ${k.endsWith("dark") ? "bg-neutral-900" : "bg-neutral-100"}`} />
                  <figcaption className="mt-2 text-sm font-semibold">{ART_LABEL[k]}</figcaption>
                  {warnings[k] && <p className="mt-1 text-xs text-amber-700">Proofreader flagged: {warnings[k]}</p>}
                </figure>
              );
            })}
          </div>
        </section>
      )}

      {!!designs?.length && (
        <section className="grid gap-3">
          <h2 className="text-xl font-extrabold">Designs</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {designs.map((d) => (
              <div key={d.id} className="card p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.mockup_urls[0] && <img src={d.mockup_urls[0]} alt={d.template.label} className="aspect-square w-full rounded-xl bg-neutral-100 object-cover" />}
                <div className="mt-3 flex items-center justify-between">
                  <b>{d.template.label}{d.look ? `, ${(lookByKey(d.look)?.label ?? d.look).toLowerCase()}` : ""}</b>
                  <span className="text-sm">{money(Number(d.unit_price))} <span className="text-neutral-400">(cost {money(Number(d.unit_cost))})</span></span>
                </div>
                {d.status === "qa_failed" && <p className="mt-1 text-xs font-semibold text-red-700">Held back by the automatic check: {d.qa_note}. Not shown to the customer.</p>}
                {!d.uses_their_logo && <p className="mt-1 text-xs text-amber-700">No printable logo found, so this uses a text version of their name.</p>}
              </div>
            ))}
          </div>
          {((p.brand?.design_notes ?? []) as string[]).map((n) => <p key={n} className="text-xs text-amber-700">{n}</p>)}
          {prop && <p className="text-sm">Proposal page: <a className="font-semibold text-[var(--brand)] underline" href={`${env.appUrl}/p/${prop.token}`} target="_blank">{`${env.appUrl}/p/${prop.token}`}</a> · viewed {prop.view_count} times</p>}
        </section>
      )}

      {msg && <EmailEditor message={msg} defaultTo={b.email ?? ""} />}

      {!b.do_not_contact && (
        <form action={doNotContact}><button className="btn-ghost text-red-700">Mark as do not contact</button></form>
      )}
    </div>
  );
}

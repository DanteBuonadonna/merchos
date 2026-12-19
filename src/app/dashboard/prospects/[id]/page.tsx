import { notFound } from "next/navigation";
import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { money } from "@/lib/core/quote";
import EmailEditor from "@/components/EmailEditor";
import { lookByKey } from "@/lib/catalog";

export default async function Prospect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { agency } = await requireAgency();
  const db = admin();
  const { data: p } = await db.from("prospects").select("*, business:businesses(*)").eq("id", id).eq("agency_id", agency.id).single();
  if (!p) notFound();
  const [{ data: designs }, { data: prop }, { data: msg }] = await Promise.all([
    db.from("designs").select("*, template:product_templates(label)").eq("prospect_id", id).order("created_at"),
    db.from("proposals").select("*").eq("prospect_id", id).maybeSingle(),
    db.from("outreach_messages").select("*").eq("prospect_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const b = p.business;
  const brand = p.brand ?? {};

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
          {b.instagram && <a className="pill underline" href={b.instagram} target="_blank">Instagram</a>}
          {b.phone && <span className="pill">{b.phone}</span>}
          {b.do_not_contact && <span className="pill bg-red-100 text-red-700">Do not contact</span>}
        </div>
        {brand.vibe && <p className="text-sm"><b>Brand:</b> {brand.vibe}. <b>Customers:</b> {brand.audience}</p>}
        {p.skip_reason && <p className="text-sm text-amber-700">Skipped: {p.skip_reason}</p>}
        {p.error && <p className="text-sm text-red-600">Last error: {p.error}</p>}
      </div>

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
                {!d.uses_their_logo && <p className="mt-1 text-xs text-amber-700">No printable logo found, so this uses a text version of their name.</p>}
              </div>
            ))}
          </div>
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

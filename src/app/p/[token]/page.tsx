import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { admin } from "@/lib/supabase/admin";
import { money, type Tier } from "@/lib/core/quote";
import { termsText } from "@/lib/terms";
import { TERMS_VERSION } from "@/lib/env";
import AcceptForm from "@/components/AcceptForm";
import { lookByKey } from "@/lib/catalog";

const name = (d: { look: string | null; template: unknown }) => {
  const base = (d.template as { label: string }).label;
  const look = d.look ? lookByKey(d.look)?.label : null;
  return look ? `${base}, ${look.toLowerCase()}` : base;
};

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Proposal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = admin();
  const { data: prop } = await db.from("proposals").select("*, agency:agencies(*), prospect:prospects(business:businesses(name))").eq("token", token).single();
  if (!prop) notFound();
  await db.from("proposals").update({ view_count: prop.view_count + 1, last_viewed_at: new Date().toISOString() }).eq("id", prop.id);
  const { data: designs } = await db.from("designs").select("id, look, mockup_urls, unit_price, variants, template:product_templates(label)").eq("prospect_id", prop.prospect_id).neq("status", "qa_failed").order("created_at");
  const a = prop.agency;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bizName = (prop.prospect as any).business.name as string;
  const tiers = prop.qty_tiers as Tier[];

  return (
    <div style={{ ["--brand" as string]: a.brand_color ?? "#2747d6" }} className="min-h-screen bg-neutral-50">
      <header className="bg-[var(--brand)] px-4 py-10 text-white">
        <div className="mx-auto max-w-5xl">
          <div className="text-sm font-semibold opacity-80">{a.name}</div>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">Merch concepts for {bizName}</h1>
          <p className="mt-3 max-w-2xl opacity-90">We made these with your branding. Pick what you like, choose sizes, and we&apos;ll handle production and shipping.</p>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(designs ?? []).map((d) => (
            <figure key={d.id} className="card p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={d.mockup_urls[0]} alt={name(d)} className="aspect-square w-full rounded-xl bg-neutral-100 object-cover" />
              <figcaption className="mt-3 flex items-center justify-between"><b>{name(d)}</b><span>{money(Number(d.unit_price))} each</span></figcaption>
            </figure>
          ))}
        </section>
        <section className="card">
          <h2 className="text-xl font-extrabold">Pricing</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {tiers.map((t) => (
              <div key={t.qty} className="rounded-xl bg-neutral-100 px-4 py-3"><div className="text-2xl font-extrabold">{t.qty}+</div><div className="text-sm">{t.discount ? `${Math.round(t.discount * 100)}% off every piece` : "Base price"}</div></div>
            ))}
          </div>
          <p className="mt-3 text-sm text-neutral-600">Minimum order {a.min_order_qty} pieces in total, mixed across products and sizes.</p>
        </section>
        {prop.status === "open" ? (
          <AcceptForm
            token={token}
            minQty={a.min_order_qty}
            tiers={tiers}
            designs={(designs ?? []).map((d) => ({ id: d.id, label: name(d), unitPrice: Number(d.unit_price), variants: d.variants }))}
            terms={termsText(a.name)}
            termsVersion={TERMS_VERSION}
          />
        ) : (
          <div className="card text-lg font-semibold">This proposal has been accepted. Thank you!</div>
        )}
        <footer className="text-sm text-neutral-500">{a.name}{a.sender_email ? ` · ${a.sender_email}` : ""}{a.postal_address ? ` · ${a.postal_address}` : ""}</footer>
      </main>
    </div>
  );
}

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { admin } from "@/lib/supabase/admin";
import { money, type Tier } from "@/lib/core/quote";
import { termsText } from "@/lib/terms";
import { TERMS_VERSION } from "@/lib/env";
import AcceptForm from "@/components/AcceptForm";
import ChangeRequestForm from "@/components/ChangeRequestForm";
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
    <div style={{ ["--brand" as string]: a.brand_color ?? "#0089cc" }} className="min-h-screen bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <span className="text-sm font-semibold">{a.name}</span>
          <a href={`/api/proposals/${token}/lookbook`} className="btn-ghost btn-sm">Download lookbook (PDF)</a>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-14 px-5 py-12">
        <section className="grid gap-4">
          <h1 className="display max-w-4xl text-4xl sm:text-6xl">Merch for {bizName}</h1>
          <p className="max-w-2xl text-lg leading-relaxed text-ink-2">We designed these around your brand. Choose the pieces you like and the sizes you need. We print everything and ship it to your door.</p>
        </section>

        <section className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {(designs ?? []).map((d) => (
            <figure key={d.id} className="grid gap-3">
              <div className="overflow-hidden rounded-md border border-line bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.mockup_urls[0]} alt={name(d)} className="aspect-square w-full object-cover" />
              </div>
              <figcaption className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{name(d)}</span>
                <span className="figure">{money(Number(d.unit_price))}<span className="font-normal text-ink-3"> each</span></span>
              </figcaption>
            </figure>
          ))}
        </section>

        <section className="grid gap-5 border-t border-line pt-10">
          <div className="grid gap-1">
            <h2 className="display text-2xl">Pricing</h2>
            <p className="text-ink-2">Mix products, colors and sizes. The more pieces in one order, the lower the price of every piece.</p>
          </div>
          <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3">
            {tiers.map((t) => (
              <div key={t.qty} className="grid gap-1 bg-white p-5">
                <span className="figure text-3xl">{t.qty}+ pieces</span>
                <span className="text-sm text-ink-2">{t.discount ? `${Math.round(t.discount * 100)}% off every piece` : "Prices as shown"}</span>
              </div>
            ))}
          </div>
          <p className="text-sm text-ink-3">Minimum order {a.min_order_qty} pieces in total.</p>
        </section>

        <ChangeRequestForm token={token} />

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
          <div className="panel p-6"><h2 className="display text-xl">Order received</h2><p className="mt-2 text-ink-2">Thank you. We&apos;ll be in touch about production and delivery.</p></div>
        )}
        <footer className="border-t border-line pt-6 text-sm text-ink-3">{a.name}{a.sender_email ? ` · ${a.sender_email}` : ""}{a.postal_address ? ` · ${a.postal_address}` : ""}</footer>
      </main>
    </div>
  );
}

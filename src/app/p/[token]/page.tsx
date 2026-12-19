import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { admin } from "@/lib/supabase/admin";
import { money, pricingOf, tierPrices, minOrder } from "@/lib/core/quote";
import { termsText } from "@/lib/terms";
import { TERMS_VERSION } from "@/lib/env";
import AcceptForm from "@/components/AcceptForm";
import ChangeRequestForm from "@/components/ChangeRequestForm";
import { lookByKey } from "@/lib/catalog";
import { logoUrl } from "@/lib/links";

const name = (d: { look: string | null; template: unknown }) => {
  const base = (d.template as { label: string }).label;
  const look = d.look ? lookByKey(d.look)?.label : null;
  return look ? `${base}, ${look.toLowerCase()}` : base;
};

export const dynamic = "force-dynamic";

const ORDER_STATUS: Record<string, string> = {
  invoiced: "Waiting for payment", paid: "Paid, going to print", submitted: "Sent to the printer", in_production: "Printing",
  shipped: "Shipped", delivered: "Delivered", issue: "We're looking into an issue", cancelled: "Cancelled",
};
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Proposal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = admin();
  const { data: prop } = await db.from("proposals").select("*, agency:agencies(*), prospect:prospects(business:businesses(name))").eq("token", token).single();
  if (!prop) notFound();
  await db.from("proposals").update({ view_count: prop.view_count + 1, last_viewed_at: new Date().toISOString() }).eq("id", prop.id);
  const { data: designs } = await db.from("designs").select("id, look, mockup_urls, unit_cost, variants, template:product_templates(label, price_overrides)").eq("prospect_id", prop.prospect_id).neq("status", "qa_failed").order("created_at");
  const a = prop.agency;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bizName = (prop.prospect as any).business.name as string;
  const pricing = pricingOf(a);
  const { data: orders } = prop.status === "open" ? { data: [] } : await db.from("orders").select("id, items, status, tracking, invoice_url, created_at").eq("proposal_id", prop.id).order("created_at", { ascending: false });
  const priced = (designs ?? []).map((d) => ({ ...d, prices: tierPrices(Number(d.unit_cost), pricing, (d.template as { price_overrides?: Record<string, number> })?.price_overrides) }));
  const lowest = (d: (typeof priced)[number]) => d.prices[d.prices.length - 1].price;

  return (
    <div style={{ ["--brand" as string]: a.brand_color ?? "#0089cc" }} className="min-h-screen bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logoUrl(a) ? <img src={logoUrl(a)!} alt={a.name} className="h-9 w-auto max-w-[200px] object-contain" /> : <span className="text-sm font-semibold">{a.name}</span>}
          <a href={`/api/proposals/${token}/lookbook`} className="btn-ghost btn-sm">Download lookbook (PDF)</a>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-14 px-5 py-12">
        <section className="grid gap-4">
          <h1 className="display max-w-4xl text-4xl sm:text-6xl">Merch for {bizName}</h1>
          <p className="max-w-2xl text-lg leading-relaxed text-ink-2">We designed these around your brand. Choose the pieces you like and the sizes you need. We print everything and ship it to your door.</p>
        </section>

        <section className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {priced.map((d) => (
            <figure key={d.id} className="grid gap-3">
              <div className="overflow-hidden rounded-md border border-line bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.mockup_urls[0]} alt={name(d)} className="aspect-square w-full object-cover" />
              </div>
              <figcaption className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{name(d)}</span>
                <span className="figure whitespace-nowrap"><span className="font-normal text-ink-3">from </span>{money(lowest(d))}</span>
              </figcaption>
            </figure>
          ))}
        </section>

        <section className="grid gap-5 border-t border-line pt-10">
          <div className="grid gap-1">
            <h2 className="display text-2xl">Pricing</h2>
            <p className="text-ink-2">Mix products, colors and sizes. The more pieces in one order, the lower the price of every piece.</p>
          </div>
          <div className="overflow-x-auto rounded-md border border-line">
            <table className="table-run">
              <thead>
                <tr><th>Price per piece</th>{pricing.tiers.map((t) => <th key={t.qty} className="text-right">{t.qty}+ pieces</th>)}</tr>
              </thead>
              <tbody>
                {priced.map((d) => (
                  <tr key={d.id}>
                    <td className="font-medium">{name(d)}</td>
                    {d.prices.map((t) => <td key={t.qty} className="figure text-right">{money(t.price)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-ink-3">Minimum order {minOrder(pricing)} pieces in total. Shipping is included.</p>
        </section>

        <ChangeRequestForm token={token} />

        {prop.status === "open" ? (
          <AcceptForm
            token={token}
            minQty={minOrder(pricing)}
            designs={priced.map((d) => ({ id: d.id, label: name(d), prices: d.prices, variants: d.variants }))}
            terms={termsText(a.name)}
            termsVersion={TERMS_VERSION}
          />
        ) : (
          <section className="grid gap-6 border-t border-line pt-10">
            <h2 className="display text-2xl">Your orders</h2>
            <div className="grid gap-3">
              {(orders ?? []).map((o) => (
                <div key={o.id} className="panel grid gap-2 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{(o.items as { qty: number }[]).reduce((n, i) => n + i.qty, 0)} pieces, {new Date(o.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                    <span className="text-sm text-ink-2">{ORDER_STATUS[o.status] ?? o.status}</span>
                  </div>
                  {o.status === "invoiced" && o.invoice_url && <a href={o.invoice_url} className="text-sm font-medium text-[var(--brand)] hover:underline">Pay the invoice</a>}
                  {(o.tracking as { carrier: string; number: string; url: string }[]).map((t) => (
                    <a key={t.number} href={t.url} target="_blank" className="text-sm font-medium text-[var(--brand)] hover:underline">Track with {t.carrier.toUpperCase()}: {t.number}</a>
                  ))}
                </div>
              ))}
            </div>
            <details className="group">
              <summary className="btn-primary cursor-pointer list-none">Order again</summary>
              <div className="mt-6">
                <AcceptForm reorder token={token} minQty={minOrder(pricing)} terms={termsText(a.name)} termsVersion={TERMS_VERSION}
                  initialQty={Object.fromEntries(((orders?.[0]?.items ?? []) as { variant_id: number; qty: number }[]).map((i) => [i.variant_id, i.qty]))}
                  designs={priced.map((d) => ({ id: d.id, label: name(d), prices: d.prices, variants: d.variants }))} />
              </div>
            </details>
          </section>
        )}
        <footer className="border-t border-line pt-6 text-sm text-ink-3">{a.name}{a.sender_email ? ` · ${a.sender_email}` : ""}{a.postal_address ? ` · ${a.postal_address}` : ""}</footer>
      </main>
    </div>
  );
}

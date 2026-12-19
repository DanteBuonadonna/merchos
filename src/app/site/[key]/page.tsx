import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { admin } from "@/lib/supabase/admin";
import { logoUrl } from "@/lib/links";
import { RegMark } from "@/components/Logo";

export const dynamic = "force-dynamic";

/** A studio's one-page site: at /site/<slug>, or at the root of its own domain. */
async function load(key: string) {
  const k = decodeURIComponent(key).toLowerCase();
  const db = admin();
  const { data: a } = await db.from("agencies").select("*").or(`slug.eq.${k.replace(/[^a-z0-9.-]/g, "")},custom_domain.eq.${k.replace(/[^a-z0-9.-]/g, "")}`).maybeSingle();
  if (!a || !a.site_enabled) return null;
  const [{ data: featured }, { data: templates }] = await Promise.all([
    db.from("prospects").select("id, business:businesses(name)").eq("agency_id", a.id).eq("featured", true).limit(12),
    db.from("product_templates").select("label").eq("agency_id", a.id).eq("active", true),
  ]);
  const ids = (featured ?? []).map((p) => p.id);
  const { data: designs } = ids.length
    ? await db.from("designs").select("prospect_id, mockup_urls, look").in("prospect_id", ids).neq("status", "qa_failed").order("created_at")
    : { data: [] };
  const work = (featured ?? []).map((p) => {
    const ds = (designs ?? []).filter((d) => d.prospect_id === p.id && d.mockup_urls?.[0]);
    // The full-front print shows the work best; fall back to the first product.
    const pick = ds.find((d) => d.look === "full_front") ?? ds[0];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return pick ? { name: (p.business as any)?.name as string, img: pick.mockup_urls[0] as string } : null;
  }).filter(Boolean) as { name: string; img: string }[];
  return { a, work, products: [...new Set((templates ?? []).map((t) => t.label as string))] };
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const d = await load((await params).key);
  return d ? { title: d.a.name, description: d.a.site_tagline ?? `Custom merch for local businesses by ${d.a.name}.` } : {};
}

const STEPS = [
  { t: "We design it", b: "Original artwork made around your name and brand, on real products." },
  { t: "You pick", b: "Choose products, colors and sizes online. Mix and match; bigger orders cost less per piece." },
  { t: "We print and ship", b: "Made to order and shipped to your door, usually within two weeks." },
];

export default async function StudioSite({ params }: { params: Promise<{ key: string }> }) {
  const d = await load((await params).key);
  if (!d) notFound();
  const { a, work, products } = d;
  const logo = logoUrl(a);
  return (
    <div style={{ ["--brand" as string]: a.brand_color ?? "#0089cc" }} className="min-h-screen bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt={a.name} className="h-9 w-auto max-w-[200px] object-contain" /> : <span className="font-semibold">{a.name}</span>}
          {a.sender_email && <a href={`mailto:${a.sender_email}`} className="btn-primary btn-sm">Get a quote</a>}
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-20 px-5 py-14">
        <section className="relative grid gap-5 overflow-hidden">
          <RegMark size={360} dot="currentColor" className="pointer-events-none absolute -top-20 -right-28 hidden text-ink/[0.05] sm:block" />
          <h1 className="display relative max-w-4xl text-4xl sm:text-6xl">{a.site_tagline || "Merch for the places people love"}</h1>
          <p className="relative max-w-2xl text-lg leading-relaxed text-ink-2">
            {a.name} makes custom {products.length ? products.join(", ").toLowerCase() : "shirts, hoodies and hats"} for local businesses. Sell it, give it to your staff, or hand it to your regulars.
          </p>
          {a.sender_email && <a href={`mailto:${a.sender_email}?subject=Merch for my business`} className="btn-ink relative justify-self-start">Email us about your business</a>}
        </section>

        {!!work.length && (
          <section className="grid gap-6">
            <h2 className="display text-2xl">Recent work</h2>
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {work.map((w) => (
                <figure key={w.name} className="grid gap-3">
                  <div className="overflow-hidden rounded-md border border-line bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={w.img} alt={`Merch for ${w.name}`} className="aspect-square w-full object-cover" />
                  </div>
                  <figcaption className="font-semibold">{w.name}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <section className="grid gap-6 border-t border-line pt-12">
          <h2 className="display text-2xl">How it works</h2>
          <ol className="grid gap-8 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.t} className="grid content-start gap-2">
                <span className="figure text-sm text-[var(--brand)]">{i + 1}</span>
                <h3 className="text-lg font-semibold">{s.t}</h3>
                <p className="text-ink-2">{s.b}</p>
              </li>
            ))}
          </ol>
        </section>

        <footer className="border-t border-line pt-6 text-sm text-ink-3">{a.name}{a.sender_email ? ` · ${a.sender_email}` : ""}{a.postal_address ? ` · ${a.postal_address}` : ""}</footer>
      </main>
    </div>
  );
}

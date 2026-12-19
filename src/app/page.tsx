import Link from "next/link";
import type { Metadata } from "next";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import Reveal from "@/components/site/Reveal";
import PressRun from "@/components/site/PressRun";
import PricingTable from "@/components/site/PricingTable";
import Faq from "@/components/site/Faq";
import { DEMO } from "@/components/site/demo";
import { RegMark } from "@/components/Logo";

export const metadata: Metadata = {
  title: "MerchOS: the merch agency in a box",
  description: "Find local businesses, design merch with their branding, and send a proposal they can order and pay from. Printing and shipping handled.",
};

const STEPS = [
  { title: "Find", body: "Pick a kind of business and a town. MerchOS pulls the ones doing well from Google, skips chains, and finds a way to reach each one.", tag: "Coffee shops in Boston · 50 found" },
  { title: "Design", body: "It reads their site and logo, then draws two original pieces: a clean chest mark and a big feature graphic. Every word is spell-checked before you see it.", tag: "2 artworks · 5 products · checked" },
  { title: "Pitch", body: "Each business gets its own proposal page, a lookbook PDF, and a message written for them: email, contact form, Instagram or Facebook.", tag: "Copy message · open DM · done" },
  { title: "Get paid", body: "They pick sizes, sign and pay online. The money goes to your Stripe; Printify prints and ships. You never touch a box.", tag: "Paid · printing · shipped" },
];

const FEATURES = [
  { title: "Outreach queue", body: "Everything ready to send, in one list, with the message already written. Copy, open, mark done." },
  { title: "Change requests", body: "Businesses upload their logo and say what to change. Describe the edit, compare versions, rebuild the products." },
  { title: "Your prices", body: "Margins by order size, or exact prices per product. Bigger orders get cheaper per piece automatically." },
  { title: "Overnight mode", body: "Queue a batch at night and the artwork is drawn at half the cost. Finish it in the morning." },
  { title: "Your brand", body: "Your logo on every proposal, lookbook and email, a one-page studio site, and your own domain." },
  { title: "Tracking and reorders", body: "Production status and tracking numbers from Printify, and an Order again button for happy customers." },
];

export default function Home() {
  return (
    <div className="bg-steel">
      <Reveal />
      <SiteNav dark />

      {/* Hero */}
      <section className="relative overflow-hidden bg-ink text-white">
        <RegMark size={900} dot="currentColor" className="pointer-events-none absolute -top-64 -right-72 text-white/[0.035]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-16 pb-20 lg:grid-cols-[1fr_1.05fr] lg:pt-24 lg:pb-28">
          <div className="grid content-start gap-7">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs text-white/70"><span className="size-1.5 rounded-full bg-cyan" />Merch agency software</span>
            <h1 className="display text-[56px] leading-[0.9] sm:text-[84px]">Find the business.<br />Design the merch.<br /><span className="text-cyan">Send the deal.</span></h1>
            <p className="max-w-lg text-lg leading-relaxed text-white/70">MerchOS finds local businesses that are doing well, designs merch with their branding, puts it on real products and sends a proposal they can order and pay from. Printing and shipping are handled.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/login?start=1" className="btn-primary min-h-12 px-6 text-base">Start free with 50 businesses</Link>
              <Link href="#how" className="inline-flex min-h-12 items-center rounded-md border border-white/20 px-6 text-base font-semibold text-white hover:border-white/50">See how it works</Link>
            </div>
            <p className="text-sm text-white/50">No card needed. No inventory. No design skills.</p>
          </div>
          <PressRun />
        </div>
        {/* Marquee of finished work */}
        <div className="relative border-t border-white/10 py-6">
          <div className="flex w-max gap-6 [animation:marquee_40s_linear_infinite] motion-reduce:[animation:none]">
            {[...DEMO, ...DEMO].map((d, i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg bg-white/5 py-2 pr-5 pl-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.img} alt="" className="size-14 rounded-md object-cover" loading="lazy" />
                <span className="grid"><span className="text-sm font-semibold text-white/90">{d.name}</span><span className="text-xs text-white/50">{d.kind}</span></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* The numbers that describe one business */}
      <section className="border-b border-line bg-white">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 divide-line px-5 py-10 sm:grid-cols-4 sm:divide-x">
          {[["50", "businesses per batch"], ["2", "original artworks each"], ["5", "products mocked up"], ["1", "link to order and pay"]].map(([n, l]) => (
            <div key={l} data-reveal className="grid gap-1 px-2 py-3 sm:px-6">
              <dt className="order-2 text-sm text-ink-2">{l}</dt>
              <dd className="display text-6xl text-ink">{n}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-16">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24">
          <div data-reveal className="grid max-w-2xl gap-4">
            <h2 className="display text-5xl sm:text-6xl">From a Google search to a paid order</h2>
            <p className="text-lg text-ink-2">The whole agency workflow, in four steps you don&apos;t have to do by hand.</p>
          </div>
          <ol className="grid gap-4 md:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal style={{ transitionDelay: `${i * 70}ms` }} className="grid content-start gap-4 rounded-xl border border-line bg-white p-7">
                <div className="flex items-center justify-between">
                  <span className="display text-6xl text-cyan">{i + 1}</span>
                  <span className="rounded-full bg-steel px-3 py-1 text-xs text-ink-2">{s.tag}</span>
                </div>
                <h3 className="display text-4xl">{s.title}</h3>
                <p className="leading-relaxed text-ink-2">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* What the business sees */}
      <section className="bg-white">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-24 lg:grid-cols-2">
          <div data-reveal className="grid gap-5">
            <h2 className="display text-5xl sm:text-6xl">They see their merch before you say a word</h2>
            <p className="text-lg leading-relaxed text-ink-2">Nobody says yes to &ldquo;want some shirts?&rdquo; People say yes to their own logo on a heavyweight tee. Every business gets a page with their designs on real products, prices that drop as the order grows, and a checkout that collects sizes, signature and payment.</p>
            <ul className="grid gap-2 text-ink-2">
              {["Their designs on tees, hoodies and hats", "Price breaks at 24, 50 and 100 pieces", "Ask for changes and upload their logo", "Sign, pay and track the order in one place"].map((x) => (
                <li key={x} className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-cyan" />{x}</li>
              ))}
            </ul>
          </div>
          <div data-reveal className="grid grid-cols-2 gap-4">
            {[DEMO[0], DEMO[1], DEMO[4], DEMO[2]].map((d, i) => (
              <figure key={d.name} className={`grid gap-2 ${i % 2 ? "translate-y-10" : ""}`}>
                <div className="overflow-hidden rounded-xl border border-line bg-[#dfe5ea]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.img} alt={`${d.name} ${d.product.toLowerCase()}`} className="aspect-square w-full object-cover transition-transform duration-700 hover:scale-[1.03]" loading="lazy" />
                </div>
                <figcaption className="flex items-baseline justify-between gap-2 px-1 text-sm"><span className="grid"><span className="font-semibold">{d.name}</span><span className="text-xs text-ink-3">{d.product}</span></span><span className="figure whitespace-nowrap text-base">from {d.price}</span></figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24">
          <div data-reveal className="grid max-w-2xl gap-4">
            <h2 className="display text-5xl sm:text-6xl">Everything after the yes, too</h2>
            <p className="text-lg text-ink-2">Changes, pricing, payments, production and reorders, without another tool.</p>
          </div>
          <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <div key={f.title} data-reveal style={{ transitionDelay: `${(i % 3) * 70}ms` }} className="grid content-start gap-3 bg-white p-7">
                <h3 className="display text-3xl">{f.title}</h3>
                <p className="leading-relaxed text-ink-2">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-16 border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24">
          <div data-reveal className="grid max-w-2xl gap-4">
            <h2 className="display text-5xl sm:text-6xl">One order pays for the month</h2>
            <p className="text-lg text-ink-2">Pay for the businesses MerchOS designs, not the ones it skips. At the default prices, one 24-shirt order earns more than the Growth plan costs.</p>
          </div>
          <PricingTable />
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-16">
        <div className="mx-auto grid max-w-4xl gap-10 px-5 py-24">
          <h2 data-reveal className="display text-5xl sm:text-6xl">Questions</h2>
          <div data-reveal><Faq /></div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden bg-ink text-white">
        <RegMark size={520} dot="currentColor" className="pointer-events-none absolute -bottom-48 -left-40 text-white/[0.05]" />
        <div className="relative mx-auto grid max-w-6xl justify-items-start gap-6 px-5 py-24">
          <h2 data-reveal className="display max-w-3xl text-6xl sm:text-7xl">Your first 50 businesses are on us</h2>
          <p data-reveal className="max-w-xl text-lg text-white/70">Pick a town, pick a kind of business, and see their merch in minutes.</p>
          <Link data-reveal href="/login?start=1" className="btn-primary min-h-12 px-6 text-base">Start free</Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

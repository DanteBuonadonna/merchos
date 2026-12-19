import type { Metadata } from "next";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import Reveal from "@/components/site/Reveal";
import PricingTable from "@/components/site/PricingTable";
import Faq from "@/components/site/Faq";

export const metadata: Metadata = { title: "Pricing · MerchOS", description: "Plans from $29 a month. Start with 50 businesses free, no card." };

export default function Pricing() {
  return (
    <div className="bg-steel">
      <Reveal />
      <SiteNav />
      <main className="mx-auto grid max-w-6xl gap-16 px-5 py-20">
        <header className="grid max-w-2xl gap-4">
          <h1 className="display text-6xl sm:text-7xl">Simple pricing</h1>
          <p className="text-lg text-ink-2">Every plan includes every feature. You pay for businesses MerchOS fully designs; the ones it skips are free.</p>
        </header>
        <PricingTable />
        <section className="grid gap-8">
          <h2 className="display text-5xl">Questions</h2>
          <Faq />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

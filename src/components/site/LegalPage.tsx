import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";

/** Shared layout for terms, privacy and refunds: readable measure, plain headings. */
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="bg-white">
      <SiteNav />
      <main className="mx-auto grid max-w-2xl gap-6 px-5 py-16 text-[16px] leading-relaxed text-ink-2 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_a]:text-cyan-deep [&_a]:underline [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-1 [&_ul]:pl-5">
        <header className="grid gap-2">
          <h1 className="display text-6xl text-ink">{title}</h1>
          <p className="text-sm text-ink-3">Last updated {updated}</p>
        </header>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

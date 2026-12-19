import Link from "next/link";
import Logo from "@/components/Logo";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

export default function SiteNav({ dark = false }: { dark?: boolean }) {
  return (
    <header className={`sticky top-0 z-40 border-b backdrop-blur ${dark ? "border-white/10 bg-ink/85 text-white" : "border-line bg-white/85 text-ink"}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        <Link href="/" aria-label="MerchOS home"><Logo className={dark ? "text-white" : ""} /></Link>
        <nav className="hidden items-center gap-7 text-sm font-medium md:flex" aria-label="Main">
          {LINKS.map((l) => <Link key={l.href} href={l.href} className={dark ? "text-white/70 hover:text-white" : "text-ink-2 hover:text-ink"}>{l.label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/login" className={`hidden rounded-md px-3 py-2 text-sm font-semibold sm:block ${dark ? "text-white/80 hover:text-white" : "text-ink-2 hover:text-ink"}`}>Sign in</Link>
          <Link href="/login?start=1" className="btn-primary btn-sm">Start free</Link>
          <details className="relative md:hidden">
            <summary className={`list-none rounded-md p-2 ${dark ? "text-white" : "text-ink"}`} aria-label="Menu">
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.8" /></svg>
            </summary>
            <div className="absolute right-0 mt-2 grid w-52 gap-1 rounded-lg border border-line bg-white p-2 text-ink shadow-lg">
              {[...LINKS, { href: "/login", label: "Sign in" }].map((l) => <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm font-medium hover:bg-steel">{l.label}</Link>)}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

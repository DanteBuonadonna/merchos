"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/dashboard", label: "Home", match: (p: string) => p === "/dashboard" || p.startsWith("/dashboard/welcome") },
  { href: "/dashboard/campaigns", label: "Campaigns", match: (p: string) => p.startsWith("/dashboard/campaigns") || p.startsWith("/dashboard/prospects") },
  { href: "/dashboard/designs", label: "Designs", match: (p: string) => p.startsWith("/dashboard/designs") },
  { href: "/dashboard/outreach", label: "Outreach", match: (p: string) => p.startsWith("/dashboard/outreach") },
  { href: "/dashboard/orders", label: "Orders", match: (p: string) => p.startsWith("/dashboard/orders") },
  { href: "/dashboard/billing", label: "Credits", match: (p: string) => p.startsWith("/dashboard/billing") },
  { href: "/dashboard/settings", label: "Settings", match: (p: string) => p.startsWith("/dashboard/settings") },
];

export default function Nav({ counts }: { counts: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:grid md:gap-0.5">
      {ITEMS.map((i) => {
        const on = i.match(path);
        return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
            className={`flex items-center justify-between gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors ${on ? "bg-steel text-ink" : "text-ink-2 hover:text-ink"}`}>
            <span className="flex items-center gap-2.5">
              <span className={`h-4 w-[3px] rounded-full ${on ? "bg-cyan" : "bg-transparent"}`} />{i.label}
            </span>
            {!!counts[i.label] && <span className="figure rounded bg-warn/10 px-1.5 text-xs text-warn">{counts[i.label]}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

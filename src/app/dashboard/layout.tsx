import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { flags } from "@/lib/env";

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const { agency } = await requireAgency();
  const live = [flags.sendEmail && "email", flags.createInvoices && "invoices", flags.placeOrders && "orders"].filter(Boolean);
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="bg-[var(--brand)] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/dashboard" className="text-lg font-extrabold tracking-tight">{agency.name}</Link>
          <nav className="flex gap-4 text-sm font-semibold">
            <Link href="/dashboard">Campaigns</Link>
            <Link href="/dashboard/orders">Orders</Link>
            <Link href="/dashboard/settings">Settings</Link>
          </nav>
          <span className="ml-auto text-xs opacity-80">{live.length ? `Live: ${live.join(", ")}` : "Test mode: nothing is sent or charged"}</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

import Link from "next/link";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { money } from "@/lib/core/quote";
import { refreshOrders } from "@/lib/core/orders";

const STATUS: Record<string, { label: string; dot: string }> = {
  invoiced: { label: "Invoice sent", dot: "bg-warn" },
  paid: { label: "Paid", dot: "bg-ok" },
  submitted: { label: "Sent to Printify", dot: "bg-cyan" },
  in_production: { label: "Printing", dot: "bg-cyan" },
  shipped: { label: "Shipped", dot: "bg-ink" },
  delivered: { label: "Delivered", dot: "bg-ok" },
  issue: { label: "Needs attention", dot: "bg-bad" },
  cancelled: { label: "Cancelled", dot: "bg-line" },
};

export default async function Orders() {
  const { agency } = await requireAgency();
  await refreshOrders(agency.id, agency.printify_shop_id).catch(() => {});
  const { data: orders } = await admin()
    .from("orders")
    .select("*, proposal:proposals(prospect_id, prospect:prospects(business:businesses(name)))")
    .eq("agency_id", agency.id)
    .order("created_at", { ascending: false });

  return (
    <div className="grid gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">Orders</h1>
        <p className="hint">Signed proposals. Production starts when the invoice is paid.</p>
      </header>
      {orders?.length ? (
        <div className="grid gap-4">
          {orders.map((o) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const pr = o.proposal as any;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const items = o.items as any[];
            const qty = items.reduce((s, i) => s + i.qty, 0);
            const st = STATUS[o.status] ?? { label: o.status, dot: "bg-ink-3" };
            return (
              <article key={o.id} className="panel grid gap-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid gap-1">
                    <Link href={`/dashboard/prospects/${pr?.prospect_id}`} className="text-lg font-semibold hover:text-cyan-deep">{pr?.prospect?.business?.name}</Link>
                    <span className="text-sm text-ink-3">{o.reorder_of ? "Reorder · " : ""}{qty} pieces · signed by {o.signer_name} on {new Date(o.signed_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                  </div>
                  <div className="grid justify-items-end gap-1">
                    <span className="figure text-2xl">{money(Number(o.subtotal))}</span>
                    <span className="inline-flex items-center gap-2 text-sm"><span className={`size-2 rounded-full ${st.dot}`} />{st.label}</span>
                  </div>
                </div>
                <table className="table-run">
                  <tbody>
                    {items.map((i, k) => <tr key={k}><td>{i.title}</td><td className="figure text-right">{i.qty}</td><td className="w-28 text-right text-ink-2">{money(i.unit_price)}</td></tr>)}
                  </tbody>
                </table>
                <div className="flex flex-wrap gap-4 text-sm">
                  {o.invoice_url && <a className="font-medium text-cyan-deep hover:underline" href={o.invoice_url} target="_blank">View invoice</a>}
                  {o.printify_order_id && <span className="text-ink-2">Printify order {o.printify_order_id}</span>}
                  {(o.tracking as { carrier: string; number: string; url: string }[]).map((t) => (
                    <a key={t.number} className="font-medium text-cyan-deep hover:underline" href={t.url} target="_blank">Track {t.carrier.toUpperCase()} {t.number}</a>
                  ))}
                  {o.status === "paid" && !o.printify_order_id && <span className="text-warn">Paid. Place the Printify order by hand, or turn on automatic orders.</span>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="panel grid gap-2 p-8"><h2 className="h-section">No orders yet</h2><p className="hint">They show up here as soon as a business signs its proposal.</p></div>
      )}
    </div>
  );
}

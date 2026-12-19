import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { money } from "@/lib/core/quote";

export default async function Orders() {
  const { agency } = await requireAgency();
  const { data: orders } = await admin()
    .from("orders")
    .select("*, proposal:proposals(prospect:prospects(business:businesses(name)))")
    .eq("agency_id", agency.id)
    .order("created_at", { ascending: false });

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Orders</h1>
      {!orders?.length && <p className="text-neutral-500">No orders yet. They appear here when a business signs a proposal.</p>}
      {(orders ?? []).map((o) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const name = (o.proposal as any)?.prospect?.business?.name;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const qty = (o.items as any[]).reduce((s, i) => s + i.qty, 0);
        return (
          <div key={o.id} className="card grid gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <b className="text-lg">{name}</b><span className="pill">{o.status}</span>
              <span className="ml-auto text-xl font-extrabold">{money(Number(o.subtotal))}</span>
            </div>
            <div className="text-sm text-neutral-600">{qty} pieces · signed by {o.signer_name} on {new Date(o.signed_at).toLocaleDateString()} · terms {o.terms_version}</div>
            <ul className="text-sm">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {(o.items as any[]).map((i, k) => <li key={k}>{i.qty} × {i.title} at {money(i.unit_price)}</li>)}
            </ul>
            <div className="flex flex-wrap gap-3 text-sm">
              {o.invoice_url && <a className="font-semibold text-[var(--brand)] underline" href={o.invoice_url} target="_blank">Invoice</a>}
              {o.printify_order_id && <span>Printify order {o.printify_order_id}</span>}
              {o.status === "paid" && !o.printify_order_id && <span className="text-amber-700">Paid. Place the Printify order by hand, or turn on PLACE_ORDERS.</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

"use client";
import { splitVariant } from "@/lib/catalog";
import { useMemo, useState } from "react";

type Variant = { id: number; title: string; cost_cents: number };
type Design = { id: string; label: string; prices: { qty: number; price: number }[]; variants: Variant[] };

const split = splitVariant;
const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "One size"];

export default function AcceptForm({ token, minQty, designs, terms, termsVersion, reorder, initialQty }: {
  token: string; minQty: number; designs: Design[]; terms: string[]; termsVersion: string;
  /** Ordering again: starts from the last order's quantities. */
  reorder?: boolean; initialQty?: Record<number, number>;
}) {
  const [color, setColor] = useState<Record<string, string>>(() => Object.fromEntries(designs.map((d) => [d.id, split(d.variants[0]?.title ?? "").color])));
  const [qty, setQty] = useState<Record<string, number>>(initialQty ?? {});
  const [ship, setShip] = useState({ first_name: "", last_name: "", email: "", phone: "", address1: "", address2: "", city: "", region: "", zip: "", country: "US" });
  const [signer, setSigner] = useState("");
  const [agree, setAgree] = useState(false);
  const [logoOk, setLogoOk] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: string }>({});

  // The price of every piece depends on how many pieces are in the whole order (products and sizes mix).
  const total = designs.reduce((s, d) => s + d.variants.reduce((t, v) => t + (qty[v.id] || 0), 0), 0);
  const unitFor = (d: Design) => ([...d.prices].reverse().find((t) => total >= t.qty) ?? d.prices[0]).price;
  const items = useMemo(() => designs.flatMap((d) => d.variants.filter((v) => qty[v.id] > 0).map((v) => ({ designId: d.id, variantId: v.id, qty: qty[v.id] }))), [designs, qty]);
  const subtotal = designs.reduce((s, d) => s + d.variants.reduce((t, v) => t + (qty[v.id] || 0), 0) * unitFor(d), 0);
  const nextBreak = designs[0]?.prices.find((t) => t.qty > total);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState({ busy: true });
    const r = await fetch(`/api/proposals/${token}/accept`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, ship, signerName: signer, agreeTerms: agree, logoAuthorized: logoOk, termsVersion, reorder: !!reorder }),
    });
    const j = await r.json();
    if (!r.ok) return setState({ error: j.error });
    if (j.invoiceUrl) window.location.href = j.invoiceUrl;
    else setState({ done: "Thanks! Your order is confirmed. We'll email your invoice shortly." });
  };

  if (state.done) return <div className="card text-lg font-semibold">{state.done}</div>;
  const field = (k: keyof typeof ship, label: string, type = "text", req = true) => (
    <label className="label">{label}<input id={`ship-${k}`} className="input" type={type} required={req} value={ship[k]} onChange={(e) => setShip({ ...ship, [k]: e.target.value })} /></label>
  );

  return (
    <form onSubmit={submit} className="grid gap-6">
      <section className="card grid gap-6">
        <h2 className="display text-xl">Build your order</h2>
        {designs.map((d) => {
          const colors = [...new Set(d.variants.map((v) => split(v.title).color))];
          const sizes = d.variants.filter((v) => split(v.title).color === color[d.id]).sort((a, b) => SIZE_ORDER.indexOf(split(a.title).size) - SIZE_ORDER.indexOf(split(b.title).size));
          return (
            <div key={d.id} className="grid gap-3 border-t border-steel-2 pt-4">
              <div className="flex flex-wrap items-center gap-3"><b>{d.label}</b><span className="figure text-sm text-ink-2">${unitFor(d).toFixed(2)} each</span>
                {colors.length > 1 && (
                  <select id={`color-${d.id}`} className="input w-auto" value={color[d.id]} onChange={(e) => setColor({ ...color, [d.id]: e.target.value })}>
                    {colors.map((c) => <option key={c}>{c}</option>)}
                  </select>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {sizes.map((v) => (
                  <label key={v.id} className="grid w-20 gap-1 text-center text-sm font-medium">{split(v.title).size}
                    <input id={`qty-${v.id}`} type="number" min={0} inputMode="numeric" className="input text-center" value={qty[v.id] ?? ""} onChange={(e) => setQty({ ...qty, [v.id]: Math.max(0, Number(e.target.value)) })} />
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-md bg-steel p-4">
          <span>{total} pieces{total < minQty ? ` · minimum ${minQty}` : nextBreak ? ` · ${nextBreak.qty - total} more for a lower price` : " · best price"}</span>
          <span className="figure text-2xl">${subtotal.toFixed(2)}</span>
        </div>
      </section>

      <section className="card grid gap-4">
        <h2 className="display text-xl">Shipping</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("first_name", "First name")}{field("last_name", "Last name")}
          {field("email", "Email", "email")}{field("phone", "Phone", "tel", false)}
          {field("address1", "Address")}{field("address2", "Apt, suite (optional)", "text", false)}
          {field("city", "City")}{field("region", "State")}{field("zip", "ZIP code")}
        </div>
      </section>

      <section className="card grid gap-4">
        <h2 className="display text-xl">Agreement</h2>
        <div className="max-h-56 overflow-y-auto rounded-md bg-steel p-4 text-sm leading-relaxed text-ink-2">
          {terms.map((t, i) => <p key={i} className="mb-2">{t}</p>)}
          <p className="text-xs text-ink-3">Version {termsVersion}</p>
        </div>
        <label className="flex items-start gap-2 text-sm"><input id="agree" type="checkbox" className="mt-1 size-4" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I agree to these terms.</label>
        <label className="flex items-start gap-2 text-sm"><input id="logo-ok" type="checkbox" className="mt-1 size-4" checked={logoOk} onChange={(e) => setLogoOk(e.target.checked)} />I own or am authorized to use the logo and name shown in these designs.</label>
        <label className="label">Type your full name to sign<input id="signer" className="input" required value={signer} onChange={(e) => setSigner(e.target.value)} /></label>
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button className="btn-primary justify-self-start" disabled={state.busy || total < minQty || !agree || !logoOk || !signer}>Sign and get invoice</button>
      </section>
    </form>
  );
}

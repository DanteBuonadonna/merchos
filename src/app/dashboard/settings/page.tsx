import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { readSecret, saveSecret } from "@/lib/crypto";
import { Printify } from "@/lib/adapters/printify";
import TemplateBuilder from "@/components/TemplateBuilder";
import { lookByKey } from "@/lib/catalog";
import SubmitButton from "@/components/SubmitButton";
import { money, pricingOf, tierPrices } from "@/lib/core/quote";

async function saveAgency(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const s = (k: string) => String(form.get(k) ?? "").trim() || null;
  await admin().from("agencies").update({
    name: s("name") ?? agency.name, sender_name: s("sender_name"), sender_email: s("sender_email"),
    email_signature: s("email_signature"), postal_address: s("postal_address"), brand_color: s("brand_color"),
  }).eq("id", agency.id);
  revalidatePath("/dashboard", "layout");
}

async function savePricing(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  // Up to 4 price breaks; a row is used when it has both a quantity and a margin.
  const tiers = [0, 1, 2, 3]
    .map((i) => ({ qty: Math.round(Number(form.get(`qty${i}`))), margin: Number(form.get(`margin${i}`)) / 100 }))
    .filter((t) => t.qty > 0 && t.margin > 0 && t.margin < 0.9)
    .sort((a, b) => a.qty - b.qty);
  if (!tiers.length) return;
  await admin().from("agencies").update({
    price_tiers: tiers,
    min_order_qty: tiers[0].qty,
    default_margin: tiers[0].margin,
    min_profit: Math.max(0, Number(form.get("min_profit")) || 0),
    shipping_per_unit: Math.max(0, Number(form.get("shipping_per_unit")) || 0),
    pricing_set: true,
  }).eq("id", agency.id);
  // Fixed prices per product: fields named ov_<templateId>_<qty>.
  const byTemplate = new Map<string, Record<string, number>>();
  for (const [k, v] of form.entries()) {
    const m = /^ov_([0-9a-f-]{36})_(\d+)$/.exec(k);
    if (!m) continue;
    const o = byTemplate.get(m[1]) ?? {};
    const n = Number(v);
    if (n > 0) o[m[2]] = Math.round(n * 100) / 100;
    byTemplate.set(m[1], o);
  }
  for (const [id, overrides] of byTemplate) {
    await admin().from("product_templates").update({ price_overrides: overrides }).eq("id", id).eq("agency_id", agency.id);
  }
  revalidatePath("/dashboard", "layout");
}

async function connectPrintify(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const token = String(form.get("token") ?? "").trim();
  if (token) await saveSecret(agency.id, "printify_token", token);
  const shopId = String(form.get("shop_id") ?? "").trim();
  if (shopId) await admin().from("agencies").update({ printify_shop_id: shopId }).eq("id", agency.id);
  revalidatePath("/dashboard/settings");
}

async function removeTemplate(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  await admin().from("product_templates").update({ active: false }).eq("id", String(form.get("id"))).eq("agency_id", agency.id);
  revalidatePath("/dashboard/settings");
}

export default async function Settings() {
  const { agency } = await requireAgency();
  const token = await readSecret(agency.id, "printify_token");
  let shops: { id: number; title: string }[] = [];
  let pfError = "";
  if (token) {
    try { shops = await new Printify(token).shops(); } catch (e) { pfError = (e as Error).message; }
  }
  const { data: templates } = await admin().from("product_templates").select("*").eq("agency_id", agency.id).eq("active", true).order("created_at");
  const hasGoogle = !!(await readSecret(agency.id, "google_refresh_token"));
  // Latest Printify cost of each product, to preview what customers will pay.
  const pricing = pricingOf(agency);
  const { data: recent } = await admin().from("designs").select("unit_cost, template_id, created_at").eq("agency_id", agency.id).order("created_at", { ascending: false }).limit(200);
  const samples = (templates ?? []).flatMap((t) => {
    const d = recent?.find((r) => r.template_id === t.id);
    return d ? [{ id: t.id as string, label: t.label as string, cost: Number(d.unit_cost), overrides: (t.price_overrides ?? {}) as Record<string, number> }] : [];
  });

  return (
    <div className="grid gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">Settings</h1>
        <p className="hint">Your studio details, Printify, and the products you offer.</p>
      </header>

      <form id="studio" action={saveAgency} className="panel grid scroll-mt-6 gap-5 p-5">
        <h2 className="h-section">Studio</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Studio name<input name="name" defaultValue={agency.name} className="input" /></label>
          <label className="label">Accent color on proposal pages<input name="brand_color" defaultValue={agency.brand_color ?? "#0089cc"} className="input" /></label>
          <label className="label">Your name, as the sender<input name="sender_name" defaultValue={agency.sender_name ?? ""} className="input" /></label>
          <label className="label">Sending email (your Google account)<input name="sender_email" defaultValue={agency.sender_email ?? ""} className="input" /></label>
          <label className="label sm:col-span-2">Business postal address, required in sales email<input name="postal_address" defaultValue={agency.postal_address ?? ""} className="input" /></label>
          <label className="label sm:col-span-2">Email signature<textarea name="email_signature" defaultValue={agency.email_signature ?? ""} className="input" rows={3} /></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <span className="inline-flex items-center gap-2 text-sm text-ink-2"><span className={`size-2 rounded-full ${hasGoogle ? "bg-ok" : "bg-warn"}`} />{hasGoogle ? "Gmail sending connected" : "Gmail not connected: sign out, sign in again and allow sending"}</span>
          <SubmitButton className="btn-primary" pending="Saving" done="Saved">Save studio</SubmitButton>
        </div>
      </form>

      <form id="pricing" action={savePricing} className="panel grid scroll-mt-6 gap-5 p-5">
        <div className="grid gap-1">
          <h2 className="h-section">Pricing</h2>
          <p className="hint">Printify charges about the same per piece at any quantity, so bigger orders get a lower price by taking a smaller margin. The first row is your minimum order.</p>
        </div>
        <div className="grid gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid grid-cols-2 gap-3 sm:max-w-md">
              <label className="label">{i === 0 ? "Minimum order (pieces)" : `Price break ${i} (pieces)`}<input name={`qty${i}`} type="number" min={1} defaultValue={pricing.tiers[i]?.qty ?? ""} className="input" /></label>
              <label className="label">Your margin %<input name={`margin${i}`} type="number" min={1} max={89} defaultValue={pricing.tiers[i] ? Math.round(pricing.tiers[i].margin * 100) : ""} className="input" /></label>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="label">Minimum profit per piece ($)<input name="min_profit" type="number" step="0.5" min={0} defaultValue={pricing.minProfit} className="input" /></label>
          <label className="label">Shipping per piece ($)<input name="shipping_per_unit" type="number" step="0.05" min={0} defaultValue={pricing.shipping} className="input" /></label>
        </div>
        {!!samples.length && (
          <div className="grid gap-2">
            <p className="text-sm text-ink-2">What customers pay. Type a price in any cell to fix it; leave it empty to use your margin. Green is your profit per piece.</p>
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="table-run">
                <thead><tr><th>Product</th><th className="text-right">Your cost</th>{pricing.tiers.map((t) => <th key={t.qty} className="text-right">{t.qty}+</th>)}</tr></thead>
                <tbody>
                  {samples.map((x) => (
                    <tr key={x.id}>
                      <td className="font-medium">{x.label}</td>
                      <td className="figure text-right text-ink-2">{money(x.cost + pricing.shipping)}</td>
                      {tierPrices(x.cost, pricing, x.overrides).map((t) => {
                        const profit = t.price - x.cost - pricing.shipping;
                        return (
                          <td key={t.qty} className="text-right">
                            <input name={`ov_${x.id}_${t.qty}`} type="number" step="0.01" min={0} aria-label={`${x.label}, ${t.qty}+ pieces`}
                              defaultValue={t.fixed ? t.price : ""} placeholder={t.price.toFixed(2)}
                              className="input figure w-24 py-1 text-right placeholder:text-ink-2" />
                            <div className={`mt-1 text-xs ${profit < 1 ? "text-bad" : "text-ok"}`}>{profit < 0 ? "loses " : "+"}{money(Math.abs(profit))}</div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <SubmitButton className="btn-primary justify-self-start" pending="Saving" done="Saved. New prices show on every open proposal">Save pricing</SubmitButton>
      </form>

      <form id="printify" action={connectPrintify} className="panel grid scroll-mt-6 gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="h-section">Printify</h2>
          <span className="inline-flex items-center gap-2 text-sm text-ink-2"><span className={`size-2 rounded-full ${token && agency.printify_shop_id ? "bg-ok" : "bg-warn"}`} />{token ? (agency.printify_shop_id ? "Connected" : "Pick a shop") : "Not connected"}</span>
        </div>
        <p className="hint">In Printify, open My account, then Connections, and create an API token. Paste it here; it&apos;s stored encrypted.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">API token {token && <span className="font-normal text-ink-3">(saved, paste a new one to replace it)</span>}<input name="token" type="password" autoComplete="off" className="input" /></label>
          {!!shops.length && (
            <label className="label">Shop for concept products
              <select name="shop_id" defaultValue={agency.printify_shop_id ?? ""} className="input">
                <option value="">Choose a shop</option>
                {shops.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </label>
          )}
        </div>
        {pfError && <p className="text-sm text-bad">{pfError}</p>}
        <SubmitButton className="btn-ghost justify-self-start" pending="Saving" done="Saved">Save Printify</SubmitButton>
      </form>

      <section id="products" className="panel grid scroll-mt-6 gap-5 p-5">
        <div className="grid gap-1">
          <h2 className="h-section">Products you offer</h2>
          <p className="hint">Each product is a Printify blank, its colors and the placements you allow. Every business gets its artwork on each one.</p>
        </div>
        {!!templates?.length && (
          <table className="table-run">
            <tbody>
              {(templates ?? []).filter((t) => t.looks?.length && t.dark_garment === null).map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.label}</td>
                  <td className="text-ink-2">{t.variant_ids.length} variants</td>
                  <td className="text-ink-2">{(t.looks ?? []).map((k: string) => lookByKey(k)?.label ?? k).join(", ")}</td>
                  <td className="text-right"><form action={removeTemplate}><input type="hidden" name="id" value={t.id} /><button className="text-sm font-medium text-ink-3 hover:text-bad">Remove</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {token ? <TemplateBuilder /> : <p className="text-sm text-warn">Connect Printify to add products.</p>}
      </section>
    </div>
  );
}

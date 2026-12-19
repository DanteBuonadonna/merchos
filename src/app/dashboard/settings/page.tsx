import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { readSecret, saveSecret } from "@/lib/crypto";
import { Printify } from "@/lib/adapters/printify";
import TemplateBuilder from "@/components/TemplateBuilder";
import { lookByKey } from "@/lib/catalog";
import SubmitButton from "@/components/SubmitButton";

async function saveAgency(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const s = (k: string) => String(form.get(k) ?? "").trim() || null;
  await admin().from("agencies").update({
    name: s("name") ?? agency.name, sender_name: s("sender_name"), sender_email: s("sender_email"),
    email_signature: s("email_signature"), postal_address: s("postal_address"), brand_color: s("brand_color"),
    default_margin: Number(form.get("default_margin")) / 100 || agency.default_margin,
    shipping_per_unit: Number(form.get("shipping_per_unit")) || agency.shipping_per_unit,
    min_order_qty: Number(form.get("min_order_qty")) || agency.min_order_qty,
  }).eq("id", agency.id);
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

  return (
    <div className="grid gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">Settings</h1>
        <p className="hint">Your studio details, Printify, and the products you offer.</p>
      </header>

      <form action={saveAgency} className="panel grid gap-5 p-5">
        <h2 className="h-section">Studio</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Studio name<input name="name" defaultValue={agency.name} className="input" /></label>
          <label className="label">Accent color on proposal pages<input name="brand_color" defaultValue={agency.brand_color ?? "#0089cc"} className="input" /></label>
          <label className="label">Your name, as the sender<input name="sender_name" defaultValue={agency.sender_name ?? ""} className="input" /></label>
          <label className="label">Sending email (your Google account)<input name="sender_email" defaultValue={agency.sender_email ?? ""} className="input" /></label>
          <label className="label sm:col-span-2">Business postal address, required in sales email<input name="postal_address" defaultValue={agency.postal_address ?? ""} className="input" /></label>
          <label className="label sm:col-span-2">Email signature<textarea name="email_signature" defaultValue={agency.email_signature ?? ""} className="input" rows={3} /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="label">Default margin %<input name="default_margin" type="number" defaultValue={Math.round(agency.default_margin * 100)} className="input" /></label>
          <label className="label">Shipping per piece ($)<input name="shipping_per_unit" type="number" step="0.01" defaultValue={agency.shipping_per_unit} className="input" /></label>
          <label className="label">Minimum order (pieces)<input name="min_order_qty" type="number" defaultValue={agency.min_order_qty} className="input" /></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <span className="inline-flex items-center gap-2 text-sm text-ink-2"><span className={`size-2 rounded-full ${hasGoogle ? "bg-ok" : "bg-warn"}`} />{hasGoogle ? "Gmail sending connected" : "Gmail not connected: sign out, sign in again and allow sending"}</span>
          <SubmitButton className="btn-primary" pending="Saving" done="Saved">Save studio</SubmitButton>
        </div>
      </form>

      <form action={connectPrintify} className="panel grid gap-5 p-5">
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

      <section className="panel grid gap-5 p-5">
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

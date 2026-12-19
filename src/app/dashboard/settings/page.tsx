import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { readSecret, saveSecret } from "@/lib/crypto";
import { Printify } from "@/lib/adapters/printify";
import TemplateBuilder from "@/components/TemplateBuilder";
import { lookByKey } from "@/lib/catalog";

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
    <div className="grid gap-6">
      <h1 className="text-2xl font-extrabold">Settings</h1>

      <form action={saveAgency} className="card grid gap-4">
        <h2 className="text-lg font-bold">Your agency</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Agency name<input name="name" defaultValue={agency.name} className="input" /></label>
          <label className="label">Brand color<input name="brand_color" defaultValue={agency.brand_color ?? "#2747d6"} className="input" /></label>
          <label className="label">Your name (sender)<input name="sender_name" defaultValue={agency.sender_name ?? ""} className="input" /></label>
          <label className="label">Sending email (your Google account)<input name="sender_email" defaultValue={agency.sender_email ?? ""} className="input" /></label>
          <label className="label sm:col-span-2">Business postal address (required by law in sales emails)<input name="postal_address" defaultValue={agency.postal_address ?? ""} className="input" /></label>
          <label className="label sm:col-span-2">Email signature<textarea name="email_signature" defaultValue={agency.email_signature ?? ""} className="input" rows={3} /></label>
          <label className="label">Default margin %<input name="default_margin" type="number" defaultValue={Math.round(agency.default_margin * 100)} className="input" /></label>
          <label className="label">Shipping estimate per piece ($)<input name="shipping_per_unit" type="number" step="0.01" defaultValue={agency.shipping_per_unit} className="input" /></label>
          <label className="label">Minimum order (pieces)<input name="min_order_qty" type="number" defaultValue={agency.min_order_qty} className="input" /></label>
        </div>
        <p className="text-sm text-neutral-600">Gmail sending: {hasGoogle ? "connected" : "not connected. Sign out and sign in again with Google and allow sending."}</p>
        <button className="btn-primary justify-self-start">Save</button>
      </form>

      <form action={connectPrintify} className="card grid gap-4">
        <h2 className="text-lg font-bold">Printify</h2>
        <p className="text-sm text-neutral-600">In Printify, go to My account → Connections → API tokens, create a token, and paste it here. It is stored encrypted.</p>
        <label className="label">API token {token && <span className="text-green-700">(saved; paste a new one to replace it)</span>}<input name="token" type="password" autoComplete="off" className="input" /></label>
        {pfError && <p className="text-sm text-red-600">{pfError}</p>}
        {!!shops.length && (
          <label className="label">Shop to create concept products in
            <select name="shop_id" defaultValue={agency.printify_shop_id ?? ""} className="input">
              <option value="">Choose a shop</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
        )}
        <button className="btn-primary justify-self-start">Save Printify</button>
      </form>

      <section className="card grid gap-4">
        <h2 className="text-lg font-bold">Products you offer</h2>
        <p className="text-sm text-neutral-600">Each product is a Printify blank, its colors and the looks you allow. The app puts every business&apos;s logo on each one.</p>
        <ul className="grid gap-2">
          {(templates ?? []).filter((t) => t.looks?.length && t.dark_garment === null).map((t) => (
            <li key={t.id} className="flex items-center justify-between rounded-xl border border-neutral-200 px-3 py-2">
              <span><b>{t.label}</b> <span className="text-sm text-neutral-500">· {t.variant_ids.length} variants · {(t.looks ?? []).map((k: string) => lookByKey(k)?.label ?? k).join(", ")}</span></span>
              <form action={removeTemplate}><input type="hidden" name="id" value={t.id} /><button className="text-sm font-semibold text-red-700">Remove</button></form>
            </li>
          ))}
        </ul>
        {token ? <TemplateBuilder /> : <p className="text-sm text-amber-700">Connect Printify to add products.</p>}
      </section>
    </div>
  );
}

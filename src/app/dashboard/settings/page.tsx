import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { readSecret, saveSecret } from "@/lib/crypto";
import { Printify } from "@/lib/adapters/printify";
import TemplateBuilder from "@/components/TemplateBuilder";
import { lookByKey } from "@/lib/catalog";
import SubmitButton from "@/components/SubmitButton";
import sharp from "sharp";
import { env } from "@/lib/env";
import { logoUrl, publicBase } from "@/lib/links";
import { addDomain, removeDomain, domainStatus, domainsReady, dnsRecord } from "@/lib/adapters/vercel";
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

async function uploadLogo(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const f = form.get("logo");
  if (!(f instanceof File) || !f.size || f.size > 10 * 1024 * 1024) return;
  // Re-encoded to PNG (also strips anything unsafe) and trimmed of empty margins.
  const png = await sharp(Buffer.from(await f.arrayBuffer())).trim({ threshold: 4 }).resize({ width: 1200, height: 600, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  const path = `${agency.id}/brand/logo-${Date.now()}.png`;
  await admin().storage.from("assets").upload(path, png, { contentType: "image/png" });
  await admin().from("agencies").update({ logo_path: path }).eq("id", agency.id);
  revalidatePath("/dashboard/settings");
}

async function saveSite(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const slug = String(form.get("slug") ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const update: Record<string, unknown> = { site_enabled: form.get("site_enabled") === "on", site_tagline: String(form.get("site_tagline") ?? "").trim().slice(0, 120) || null };
  if (slug) {
    const { data: taken } = await admin().from("agencies").select("id").eq("slug", slug).neq("id", agency.id).maybeSingle();
    if (!taken) update.slug = slug;
  }
  await admin().from("agencies").update(update).eq("id", agency.id);
  revalidatePath("/dashboard/settings");
}

async function saveDomain(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const domain = String(form.get("domain") ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain) || !domainsReady()) return;
  const { data: taken } = await admin().from("agencies").select("id").eq("custom_domain", domain).neq("id", agency.id).maybeSingle();
  if (taken) return;
  if (agency.custom_domain && agency.custom_domain !== domain) await removeDomain(agency.custom_domain);
  await addDomain(domain);
  await admin().from("agencies").update({ custom_domain: domain, domain_verified: false }).eq("id", agency.id);
  revalidatePath("/dashboard/settings");
}

async function checkDomain() {
  "use server";
  const { agency } = await requireAgency();
  if (!agency.custom_domain || !domainsReady()) return;
  const st = await domainStatus(agency.custom_domain);
  await admin().from("agencies").update({ domain_verified: st.verified }).eq("id", agency.id);
  revalidatePath("/dashboard/settings");
}

async function dropDomain() {
  "use server";
  const { agency } = await requireAgency();
  if (agency.custom_domain && domainsReady()) await removeDomain(agency.custom_domain);
  await admin().from("agencies").update({ custom_domain: null, domain_verified: false }).eq("id", agency.id);
  revalidatePath("/dashboard/settings");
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

export default async function Settings({ searchParams }: { searchParams: Promise<{ stripe_error?: string }> }) {
  const { stripe_error } = await searchParams;
  const { agency } = await requireAgency();
  const token = await readSecret(agency.id, "printify_token");
  let shops: { id: number; title: string }[] = [];
  let pfError = "";
  if (token) {
    try { shops = await new Printify(token).shops(); } catch (e) { pfError = (e as Error).message; }
  }
  const { data: templates } = await admin().from("product_templates").select("*").eq("agency_id", agency.id).eq("active", true).order("created_at");
  const hasGoogle = !!(await readSecret(agency.id, "google_refresh_token"));
  const domain = agency.custom_domain && domainsReady() && !agency.domain_verified ? await domainStatus(agency.custom_domain).catch(() => null) : null;
  const siteUrl = agency.custom_domain && agency.domain_verified ? `https://${agency.custom_domain}` : agency.slug ? `${env.appUrl}/site/${agency.slug}` : null;
  // Latest Printify cost of each product, to preview what customers will pay.
  const pricing = pricingOf(agency);
  const { data: recent } = await admin().from("designs").select("unit_cost, template_id, created_at").eq("agency_id", agency.id).order("created_at", { ascending: false }).limit(200);
  const samples = (templates ?? []).flatMap((t) => {
    const d = recent?.find((r) => r.template_id === t.id);
    return d ? [{ id: t.id as string, label: t.label as string, cost: Number(d.unit_cost), overrides: (t.price_overrides ?? {}) as Record<string, number> }] : [];
  });

  const sections = [["studio", "Studio"], ["printify", "Printify"], ["products", "Products"], ["pricing", "Pricing"], ["payments", "Getting paid"], ["brand", "Brand and studio page"], ["domain", "Your domain"]];
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[200px_1fr]">
      <nav aria-label="Settings sections" className="top-8 grid gap-0.5 lg:sticky">
        <h1 className="h-page mb-4">Settings</h1>
        <div className="flex gap-1 overflow-x-auto lg:grid lg:gap-0.5">
          {sections.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-ink-2 hover:bg-white hover:text-ink">{label}</a>
          ))}
        </div>
      </nav>
      <div className="grid min-w-0 gap-8">

      <form id="studio" action={saveAgency} className="order-1 panel grid scroll-mt-6 gap-5 p-5">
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

      <form id="pricing" action={savePricing} className="order-4 panel grid scroll-mt-6 gap-5 p-5">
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

      <section id="payments" className="order-5 panel grid scroll-mt-6 gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="h-section">Getting paid</h2>
          <span className="inline-flex items-center gap-2 text-sm text-ink-2"><span className={`size-2 rounded-full ${agency.stripe_charges_enabled ? "bg-ok" : "bg-warn"}`} />{agency.stripe_charges_enabled ? "Stripe connected" : agency.stripe_account_id ? "Finish Stripe sign-up" : "Not connected"}</span>
        </div>
        <p className="hint">Businesses pay your invoices by card or bank, and the money goes straight to your own Stripe account. Stripe asks for your details and bank once; it takes about five minutes.</p>
        {stripe_error && <p className="text-sm text-bad">Stripe said: {stripe_error}</p>}
        {env.stripeSecret ? (
          <a href="/api/stripe/connect?start=1" className={`${agency.stripe_charges_enabled ? "btn-ghost" : "btn-primary"} justify-self-start`}>{agency.stripe_charges_enabled ? "Open Stripe sign-up again" : agency.stripe_account_id ? "Continue Stripe sign-up" : "Connect Stripe"}</a>
        ) : (
          <p className="text-sm text-warn">Payments aren&apos;t switched on for MerchOS yet.</p>
        )}
      </section>

      <section id="brand" className="order-6 panel grid scroll-mt-6 gap-5 p-5">
        <div className="grid gap-1">
          <h2 className="h-section">Your brand and studio page</h2>
          <p className="hint">Your logo goes on proposal pages, lookbooks and emails. The studio page is a one-page site that shows what you make and the work you choose.</p>
        </div>
        <form action={uploadLogo} className="flex flex-wrap items-end gap-4">
          <div className="grid size-24 place-items-center rounded-md border border-line bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoUrl(agency) ? <img src={logoUrl(agency)!} alt="Your logo" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-ink-3">No logo</span>}
          </div>
          <label className="label">Logo (PNG with a transparent background works best)<input name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="input file:mr-3 file:rounded file:border-0 file:bg-steel file:px-3 file:py-1 file:text-sm file:font-semibold" /></label>
          <SubmitButton className="btn-ghost" pending="Uploading" done="Saved">Upload logo</SubmitButton>
        </form>
        <form action={saveSite} className="grid gap-4 border-t border-line pt-4">
          <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" name="site_enabled" defaultChecked={!!agency.site_enabled} className="size-4 accent-[var(--color-cyan)]" />Publish my studio page</label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label">Headline<input name="site_tagline" defaultValue={agency.site_tagline ?? ""} placeholder="Merch for the places people love" className="input" /></label>
            <label className="label">Page address<div className="flex items-center gap-1 text-sm text-ink-3">{env.appUrl.replace(/^https?:\/\//, "")}/site/<input name="slug" defaultValue={agency.slug ?? ""} className="input" /></div></label>
          </div>
          <p className="text-xs text-ink-3">Work appears on it only when you turn on &quot;Show on my studio page&quot; for a business. Ask the business first: it shows their name and logo.</p>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton className="btn-ghost" pending="Saving" done="Saved">Save studio page</SubmitButton>
            {siteUrl && agency.site_enabled && <a href={siteUrl} target="_blank" className="text-sm font-medium text-cyan-deep hover:underline">View it</a>}
          </div>
        </form>
      </section>

      <section id="domain" className="order-7 panel grid scroll-mt-6 gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="h-section">Your own domain <span className="font-normal text-ink-3">(optional)</span></h2>
          {agency.custom_domain && <span className="inline-flex items-center gap-2 text-sm text-ink-2"><span className={`size-2 rounded-full ${agency.domain_verified ? "bg-ok" : "bg-warn"}`} />{agency.domain_verified ? "Live" : "Waiting for DNS"}</span>}
        </div>
        <p className="hint">Put your studio page and proposal links on your own address, like merch.yourstudio.com. Proposals work without this.</p>
        {!domainsReady() ? (
          <p className="text-sm text-warn">Custom domains aren&apos;t switched on for MerchOS yet.</p>
        ) : agency.custom_domain ? (
          <div className="grid gap-3">
            {!agency.domain_verified && (
              <>
                <p className="text-sm">At the company you bought <b>{agency.custom_domain.split(".").slice(-2).join(".")}</b> from (GoDaddy, Namecheap, Squarespace and so on), open DNS settings and add this record:</p>
                <table className="table-run max-w-xl rounded-md border border-line">
                  <thead><tr><th>Type</th><th>Name / host</th><th>Value / points to</th></tr></thead>
                  <tbody>
                    <tr><td className="font-semibold">{dnsRecord(agency.custom_domain).type}</td><td>{dnsRecord(agency.custom_domain).host}</td><td className="break-all">{dnsRecord(agency.custom_domain).value}</td></tr>
                    {domain?.needsTxt.map((v) => <tr key={v.value}><td className="font-semibold">{v.type}</td><td>{v.domain}</td><td className="break-all">{v.value}</td></tr>)}
                  </tbody>
                </table>
                <p className="text-xs text-ink-3">Changes can take a few minutes, sometimes a few hours. Then press Check.</p>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {!agency.domain_verified && <form action={checkDomain}><SubmitButton className="btn-primary btn-sm" pending="Checking" done="Checked">Check</SubmitButton></form>}
              {agency.domain_verified && <a href={publicBase(agency)} target="_blank" className="btn-ghost btn-sm">Open {agency.custom_domain}</a>}
              <form action={dropDomain}><button className="btn-ghost btn-sm">Remove domain</button></form>
            </div>
          </div>
        ) : (
          <form action={saveDomain} className="flex flex-wrap items-end gap-3">
            <label className="label">Domain<input name="domain" placeholder="merch.yourstudio.com" className="input" /></label>
            <SubmitButton className="btn-ghost" pending="Adding" done="Added">Use this domain</SubmitButton>
          </form>
        )}
      </section>

      <form id="printify" action={connectPrintify} className="order-2 panel grid scroll-mt-6 gap-5 p-5">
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

      <section id="products" className="order-3 panel grid scroll-mt-6 gap-5 p-5">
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
    </div>
  );
}

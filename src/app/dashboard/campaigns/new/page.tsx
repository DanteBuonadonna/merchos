import { redirect } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { MAX_BATCH } from "@/lib/core/discover";

async function create(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const n = (k: string) => Number(form.get(k));
  const { data, error } = await admin().from("campaigns").insert({
    agency_id: agency.id,
    name: String(form.get("name") || `${form.get("industry")} in ${form.get("location")}`),
    industry: String(form.get("industry")),
    location: String(form.get("location")),
    target_count: Math.min(n("target_count") || 25, MAX_BATCH),
    min_rating: n("min_rating") || 3.5,
    min_reviews: n("min_reviews") || 20,
    max_reviews: n("max_reviews") || 3000,
    margin: n("margin") ? n("margin") / 100 : null,
    spend_cap_usd: n("spend_cap") || 15,
    template_ids: form.getAll("template_ids").map(String),
  }).select("id").single();
  if (error) throw error;
  redirect(`/dashboard/campaigns/${data.id}`);
}

export default async function NewCampaign() {
  const { agency } = await requireAgency();
  const { data: templates } = await admin().from("product_templates").select("id,label").eq("agency_id", agency.id).eq("active", true);
  return (
    <form action={create} className="grid max-w-3xl gap-8">
      <header className="grid gap-2">
        <h1 className="h-page">New campaign</h1>
        <p className="hint">One kind of business in one area. MerchOS finds the ones doing well and skips anyone it can&apos;t reach.</p>
      </header>

      <section className="panel grid gap-5 p-5">
        <h2 className="h-section">Who to look for</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Type of business<input name="industry" required placeholder="Bars" className="input" /></label>
          <label className="label">Area<input name="location" required placeholder="Ocean City, NJ" className="input" /></label>
          <label className="label">Businesses to find (up to {MAX_BATCH})<input name="target_count" type="number" min={1} max={MAX_BATCH} defaultValue={25} className="input" /></label>
          <label className="label">Campaign name (optional)<input name="name" placeholder="Shore bars, winter" className="input" /></label>
        </div>
      </section>

      <section className="panel grid gap-5 p-5">
        <div className="grid gap-1">
          <h2 className="h-section">Only businesses that are doing well</h2>
          <p className="text-sm text-ink-3">Based on Google rating and review count. A very high review count usually means a chain or a tourist spot.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="label">Lowest rating<input name="min_rating" type="number" step="0.1" defaultValue={3.5} className="input" /></label>
          <label className="label">Fewest reviews<input name="min_reviews" type="number" defaultValue={20} className="input" /></label>
          <label className="label">Most reviews<input name="max_reviews" type="number" defaultValue={3000} className="input" /></label>
        </div>
      </section>

      <section className="panel grid gap-5 p-5">
        <h2 className="h-section">Products</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {(templates ?? []).map((t) => (
            <label key={t.id} className="flex items-center gap-3 rounded-md border border-line px-3 py-2.5 text-sm font-medium has-[:checked]:border-ink">
              <input type="checkbox" name="template_ids" value={t.id} defaultChecked className="size-4 accent-[var(--color-cyan)]" />{t.label}
            </label>
          ))}
        </div>
        {!templates?.length && <p className="text-sm text-warn">Add products in Settings first.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Margin % (blank uses your default, {Math.round(agency.default_margin * 100)}%)<input name="margin" type="number" className="input" /></label>
          <label className="label">Spending cap for this campaign ($)<input name="spend_cap" type="number" defaultValue={15} className="input" /></label>
        </div>
        <p className="text-sm text-ink-3">Each designed business uses 1 credit. Overnight mode draws the artwork at half price. A batch of 50 takes about half an hour, four at a time.</p>
      </section>

      <button className="btn-primary justify-self-start">Create campaign</button>
    </form>
  );
}

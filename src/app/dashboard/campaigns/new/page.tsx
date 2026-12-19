import { redirect } from "next/navigation";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";

async function create(form: FormData) {
  "use server";
  const { agency } = await requireAgency();
  const n = (k: string) => Number(form.get(k));
  const { data, error } = await admin().from("campaigns").insert({
    agency_id: agency.id,
    name: String(form.get("name") || `${form.get("industry")} in ${form.get("location")}`),
    industry: String(form.get("industry")),
    location: String(form.get("location")),
    target_count: Math.min(n("target_count") || 25, 200),
    min_rating: n("min_rating") || 4.3,
    min_reviews: n("min_reviews") || 150,
    max_reviews: n("max_reviews") || 3000,
    margin: n("margin") ? n("margin") / 100 : null,
    spend_cap_usd: n("spend_cap") || 25,
    template_ids: form.getAll("template_ids").map(String),
  }).select("id").single();
  if (error) throw error;
  redirect(`/dashboard/campaigns/${data.id}`);
}

export default async function NewCampaign() {
  const { agency } = await requireAgency();
  const { data: templates } = await admin().from("product_templates").select("id,label").eq("agency_id", agency.id).eq("active", true);
  return (
    <form action={create} className="card grid max-w-2xl gap-4">
      <h1 className="text-2xl font-extrabold">New campaign</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">Type of business<input name="industry" required placeholder="cocktail bars" className="input" /></label>
        <label className="label">Area<input name="location" required placeholder="Ocean City, NJ" className="input" /></label>
        <label className="label">How many prospects<input name="target_count" type="number" defaultValue={25} className="input" /></label>
        <label className="label">Campaign name (optional)<input name="name" className="input" /></label>
      </div>
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-bold">Only businesses that are doing well</legend>
        <label className="label">Min Google rating<input name="min_rating" type="number" step="0.1" defaultValue={4.3} className="input" /></label>
        <label className="label">Min reviews<input name="min_reviews" type="number" defaultValue={150} className="input" /></label>
        <label className="label">Max reviews<input name="max_reviews" type="number" defaultValue={3000} className="input" /></label>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-bold">Products to design</legend>
        {(templates ?? []).map((t) => (
          <label key={t.id} className="flex items-center gap-2"><input type="checkbox" name="template_ids" value={t.id} defaultChecked className="size-4" />{t.label}</label>
        ))}
        {!templates?.length && <p className="text-sm text-amber-700">Add products in Settings first.</p>}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">Margin % (blank = default {Math.round(agency.default_margin * 100)}%)<input name="margin" type="number" className="input" /></label>
        <label className="label">Spending cap for AI and search ($)<input name="spend_cap" type="number" defaultValue={25} className="input" /></label>
      </div>
      <button className="btn-primary justify-self-start">Create campaign</button>
    </form>
  );
}

import { admin } from "@/lib/supabase/admin";

/** Approximate list prices, used to log what each call costs. Update as providers change prices. */
export const PRICES = {
  places_text_search: 0.035, // Text Search Enterprise, per call
  llm_call: 0.004,           // small model, ~3k tokens in / 600 out
  image_draft: 0.034,      // Nano Banana 2.1, 1K image, standard price
  image_batch: 0.017,      // same model through the overnight Batch API (half price)
  image_generation: 0.12,  // best Gemini image model, per image (no longer used by default)
};

export async function logUsage(agencyId: string, provider: string, operation: string, costUsd: number, prospectId?: string, units = 1) {
  await admin().from("usage_events").insert({ agency_id: agencyId, provider, operation, cost_usd: costUsd, units, prospect_id: prospectId ?? null });
}

export async function campaignSpend(agencyId: string, campaignId: string) {
  const db = admin();
  const { data: ps } = await db.from("prospects").select("id").eq("agency_id", agencyId).eq("campaign_id", campaignId);
  const ids = (ps ?? []).map((p) => p.id);
  if (!ids.length) return 0;
  const { data } = await db.from("usage_events").select("cost_usd").eq("agency_id", agencyId).in("prospect_id", ids);
  return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
}

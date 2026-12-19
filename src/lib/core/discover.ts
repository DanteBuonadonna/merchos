import { admin } from "@/lib/supabase/admin";
import { searchPlaces } from "@/lib/adapters/places";
import { logUsage, PRICES } from "@/lib/usage";

/** Most businesses one batch will look for. Keeps runs fast and stops runaway spending. */
export const MAX_BATCH = 50;

const SYNONYMS: Record<string, string[]> = {
  bar: ["bars", "pubs", "taverns", "cocktail bars", "sports bars", "breweries"],
  gym: ["gyms", "fitness studios", "crossfit gyms", "boxing gyms", "yoga studios"],
  cafe: ["coffee shops", "cafes", "bakeries", "breakfast spots"],
  restaurant: ["restaurants", "pizza places", "diners", "bbq restaurants", "seafood restaurants"],
};

function phrasings(industry: string, location: string) {
  const key = Object.keys(SYNONYMS).find((k) => industry.toLowerCase().includes(k) || SYNONYMS[k].some((s) => industry.toLowerCase().includes(s)));
  const terms = [industry, ...(key ? SYNONYMS[key] : [])];
  return [...new Set(terms.map((t) => t.toLowerCase()))].map((t) => `${t} in ${location}`);
}

const CHAIN_HINTS = /(planet fitness|la fitness|anytime fitness|starbucks|dunkin|applebee|chili's|buffalo wild|crunch fitness|orangetheory|f45|mcdonald|subway|domino|panera|olive garden)/i;

/**
 * Finds businesses for a campaign with Google Places and stores them as prospects.
 * Applies the "doing well" filter: open, rated min_rating+, and within the review band.
 */
export async function discover(agencyId: string, campaignId: string) {
  const db = admin();
  const { data: c, error } = await db.from("campaigns").select("*").eq("id", campaignId).eq("agency_id", agencyId).single();
  if (error || !c) throw new Error("Campaign not found");
  await db.from("campaigns").update({ status: "discovering" }).eq("id", campaignId);

  let kept = 0;
  let calls = 0;
  const target = Math.min(c.target_count, MAX_BATCH);
  // Google returns at most 60 places per phrasing, so try a few phrasings of the same search.
  const queries = phrasings(c.industry, c.location);
  let qi = 0;
  let pageToken: string | undefined;

  while (kept < target && calls < 12 && qi < queries.length) {
    const { places, nextPageToken } = await searchPlaces(queries[qi], pageToken);
    calls++;
    await logUsage(agencyId, "google_places", "text_search", PRICES.places_text_search);

    for (const p of places) {
      const { data: biz } = await db
        .from("businesses")
        .upsert({
          agency_id: agencyId, google_place_id: p.placeId, name: p.name, website: p.website ?? null,
          address: p.address ?? null, phone: p.phone ?? null, rating: p.rating ?? null,
          review_count: p.reviewCount ?? null, types: p.types,
        }, { onConflict: "agency_id,google_place_id" })
        .select("id, do_not_contact")
        .single();
      if (!biz) continue;

      let skip: string | null = null;
      if (biz.do_not_contact) skip = "On do-not-contact list";
      else if (p.status && p.status !== "OPERATIONAL") skip = "Not operating";
      else if (!p.website) skip = "No website";
      else if ((p.rating ?? 0) < Number(c.min_rating)) skip = `Rating ${p.rating ?? "none"} below ${c.min_rating}`;
      else if ((p.reviewCount ?? 0) < c.min_reviews) skip = `Only ${p.reviewCount ?? 0} reviews`;
      else if ((p.reviewCount ?? 0) > c.max_reviews) skip = "Too large (likely a chain or tourist spot)";
      else if (CHAIN_HINTS.test(p.name)) skip = "Franchise or chain";

      const { data: existing } = await db.from("prospects").select("id").eq("campaign_id", campaignId).eq("business_id", biz.id).maybeSingle();
      if (existing) continue;
      await db.from("prospects").insert({
        agency_id: agencyId, campaign_id: campaignId, business_id: biz.id,
        stage: skip ? "skipped" : "found", qualified: !skip, skip_reason: skip,
      });
      if (!skip) kept++;
      if (kept >= target) break;
    }
    if (nextPageToken) pageToken = nextPageToken;
    else { qi++; pageToken = undefined; }
  }
  await db.from("campaigns").update({ status: "ready" }).eq("id", campaignId);
  return { kept, calls };
}

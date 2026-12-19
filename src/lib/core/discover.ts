import { admin } from "@/lib/supabase/admin";
import { searchPlaces } from "@/lib/adapters/places";
import { logUsage, PRICES } from "@/lib/usage";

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

  let pageToken: string | undefined;
  let kept = 0;
  let calls = 0;
  const query = `${c.industry} in ${c.location}`;

  while (kept < c.target_count && calls < 8) {
    const { places, nextPageToken } = await searchPlaces(query, pageToken);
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
      if (kept >= c.target_count) break;
    }
    if (!nextPageToken) break;
    pageToken = nextPageToken;
  }
  await db.from("campaigns").update({ status: "ready" }).eq("id", campaignId);
  return { kept, calls };
}

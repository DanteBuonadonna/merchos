import { env } from "@/lib/env";

export type PlaceResult = {
  placeId: string;
  name: string;
  address?: string;
  website?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  types: string[];
  status?: string;
};

const FIELDS = [
  "places.id", "places.displayName", "places.formattedAddress", "places.websiteUri",
  "places.nationalPhoneNumber", "places.rating", "places.userRatingCount", "places.types",
  "places.businessStatus", "nextPageToken",
].join(",");

/** Google Places API (New) Text Search. One call returns up to 20 places. */
export async function searchPlaces(query: string, pageToken?: string) {
  if (!env.googlePlacesKey) throw new Error("GOOGLE_PLACES_API_KEY is not set");
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.googlePlacesKey, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({ textQuery: query, pageSize: 20, ...(pageToken ? { pageToken } : {}) }),
  });
  if (!res.ok) throw new Error(`Places search failed: ${res.status} ${await res.text()}`);
  const json = await res.json();
  type Raw = { id: string; displayName?: { text: string }; formattedAddress?: string; websiteUri?: string; nationalPhoneNumber?: string; rating?: number; userRatingCount?: number; types?: string[]; businessStatus?: string };
  const places: PlaceResult[] = (json.places ?? []).map((p: Raw) => ({
    placeId: p.id,
    name: p.displayName?.text ?? "Unknown",
    address: p.formattedAddress,
    website: p.websiteUri,
    phone: p.nationalPhoneNumber,
    rating: p.rating,
    reviewCount: p.userRatingCount,
    types: p.types ?? [],
    status: p.businessStatus,
  }));
  return { places, nextPageToken: json.nextPageToken as string | undefined };
}

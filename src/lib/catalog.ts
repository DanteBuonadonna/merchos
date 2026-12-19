// Shared product knowledge: placement looks, garment color shades, recommended blanks.

export type Placement = { position: string; x: number; y: number; scale: number; art: "mark" | "feature" };
export type Look = { key: string; label: string; placements: Placement[]; hats?: boolean };

// x/y are the art's center inside Printify's print area (0..1); scale is its share of the area's width.
// Left chest is on the wearer's left, so it sits on the right of the front print area.
// "mark" = the small one-ink chest/hat artwork; "feature" = the big illustrated graphic.
export const LOOKS: Look[] = [
  { key: "left_chest", label: "Left chest", placements: [{ position: "front", x: 0.72, y: 0.2, scale: 0.24, art: "mark" }] },
  { key: "center_chest", label: "Center chest", placements: [{ position: "front", x: 0.5, y: 0.22, scale: 0.36, art: "mark" }] },
  { key: "full_front", label: "Full front", placements: [{ position: "front", x: 0.5, y: 0.4, scale: 0.8, art: "feature" }] },
  { key: "big_back", label: "Big back", placements: [{ position: "back", x: 0.5, y: 0.36, scale: 0.8, art: "feature" }] },
  { key: "chest_and_back", label: "Left chest + big back", placements: [
    { position: "front", x: 0.72, y: 0.2, scale: 0.24, art: "mark" },
    { position: "back", x: 0.5, y: 0.36, scale: 0.8, art: "feature" },
  ] },
  { key: "upper_back", label: "Upper back (under collar)", placements: [{ position: "back", x: 0.5, y: 0.12, scale: 0.3, art: "mark" }] },
  { key: "hat_front", label: "Hat front", placements: [{ position: "front", x: 0.5, y: 0.5, scale: 0.75, art: "mark" }], hats: true },
];

export const lookByKey = (k: string) => LOOKS.find((l) => l.key === k);

/** Looks a product can use, given the print areas its variants have. */
export const looksFor = (positions: string[]) =>
  LOOKS.filter((l) => l.placements.every((p) => positions.includes(p.position)));

const DARK = /(black|navy|charcoal|forest|maroon|burgundy|brown|espresso|graphite|midnight|dark|military|olive|army|slate|oxford|pepper|deep|true royal|royal|purple|hunter|cardinal|red|teal|smoke|storm|denim|blue jean)/i;
const LIGHT = /(white|natural|ivory|cream|bone|sand|khaki|ash|silver|light|pale|pink|yellow|butter|banana|lemon|mint|peach|tan|oat|heather grey|sport grey|grey|gray|chalky|vintage white|lavender|sky|seafoam|orchid)/i;

/** True when a garment color needs a light-colored logo. Names decide; unknown colors count as light. */
export function isDarkColor(color: string) {
  if (/light|pale|ash|sport grey|heather grey|ice|chalky/i.test(color)) return false;
  if (DARK.test(color)) return true;
  if (LIGHT.test(color)) return false;
  return false;
}

const SIZE_RE = /^(xxs|xs|s|m|l|xl|xxl|xxxl|[2-6]xl|one size|os|youth .+|\d+(\.\d+)?(oz| ?in))$/i;

/**
 * Printify variant titles put color and size in either order ("Black / L" or "L / Black"),
 * and hats add extras ("White / Light Brown patch / One size"). The color is the first part that isn't a size.
 */
export function splitVariant(title: string) {
  const parts = title.split(" / ").map((p) => p.trim());
  const ci = parts.findIndex((p) => !SIZE_RE.test(p));
  const color = ci >= 0 ? parts[ci] : parts[0];
  const rest = parts.filter((_, i) => i !== (ci >= 0 ? ci : 0));
  return { color, size: rest.join(" / ") || "One size" };
}

export const colorOf = (variantTitle: string) => splitVariant(variantTitle).color;

/** Blanks worth offering first: heavier, softer pieces that local spots actually sell. */
export const RECOMMENDED = [
  { search: "1717", match: /comfort colors.*1717|1717.*comfort colors|garment[- ]dyed heavyweight/i, label: "Heavyweight tee", why: "Comfort Colors 1717: thick, soft, vintage merch look" },
  { search: "18500", match: /18500|heavy blend.*hood/i, label: "Hoodie", why: "Gildan 18500: the standard hoodie, embroidery-friendly" },
  { search: "dad", match: /6245|dad (hat|cap)|classic dad/i, label: "Dad hat", why: "Yupoong 6245CM: the classic embroidered cap" },
  { search: "18000", match: /18000|heavy blend.*crew/i, label: "Crewneck", why: "Gildan 18000: cheaper than a hoodie, good for cafés and golf clubs" },
];

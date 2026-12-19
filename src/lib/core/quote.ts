/*
  Volume pricing. Printify charges about the same per piece at any quantity, so bigger orders get a
  lower price by taking a lower margin, never by going under a minimum profit per piece.
*/
export type PriceTier = { qty: number; margin: number };
export type Pricing = { tiers: PriceTier[]; minProfit: number; shipping: number };

export const DEFAULT_TIERS: PriceTier[] = [
  { qty: 24, margin: 0.3 },
  { qty: 50, margin: 0.25 },
  { qty: 100, margin: 0.2 },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function pricingOf(agency: any): Pricing {
  const tiers = (Array.isArray(agency?.price_tiers) && agency.price_tiers.length ? agency.price_tiers : DEFAULT_TIERS) as PriceTier[];
  return {
    tiers: [...tiers].sort((a, b) => a.qty - b.qty),
    minProfit: Number(agency?.min_profit ?? 3),
    shipping: Number(agency?.shipping_per_unit ?? 0),
  };
}

/** Price ending in .99 that keeps `margin`, and never less than cost + shipping + the minimum profit. */
export function priceAt(unitCost: number, p: Pricing, margin: number) {
  const base = unitCost + p.shipping;
  const byMargin = Math.ceil(base / (1 - margin)) - 0.01;
  const floor = Math.ceil(base + p.minProfit) - 0.01;
  return Math.max(byMargin, floor);
}

/** Fixed prices you set for a product, by quantity break ({"24": 19.99}). */
export type Overrides = Record<string, number> | null | undefined;
const fixed = (o: Overrides, qty: number) => {
  const v = Number(o?.[String(qty)]);
  return v > 0 ? v : undefined;
};

/** The price of one product at every quantity break: your fixed price where you set one, otherwise the margin math. */
export function tierPrices(unitCost: number, p: Pricing, overrides?: Overrides) {
  return p.tiers.map((t) => ({ qty: t.qty, price: fixed(overrides, t.qty) ?? priceAt(unitCost, p, t.margin), fixed: !!fixed(overrides, t.qty) }));
}

/** Price per piece for an order of `totalQty` pieces in all (products and sizes mix). */
export function priceFor(unitCost: number, p: Pricing, totalQty: number, overrides?: Overrides) {
  const tier = [...p.tiers].reverse().find((t) => totalQty >= t.qty) ?? p.tiers[0];
  return fixed(overrides, tier.qty) ?? priceAt(unitCost, p, tier.margin);
}

export const minOrder = (p: Pricing) => p.tiers[0]?.qty ?? 24;
export const money = (n: number) => `$${n.toFixed(2)}`;

/** Price per unit so the agency keeps `margin` of the price after blank cost and shipping. */
export function unitPrice(unitCost: number, shippingPerUnit: number, margin: number) {
  const raw = (unitCost + shippingPerUnit) / (1 - margin);
  return Math.max(Math.ceil(raw) - 0.01, unitCost + shippingPerUnit + 1);
}

export type Tier = { qty: number; discount: number };

export function tiersFor(minQty: number): Tier[] {
  return [
    { qty: minQty, discount: 0 },
    { qty: minQty * 2, discount: 0.05 },
    { qty: minQty * 4, discount: 0.1 },
  ];
}

/** Discount for an order of `qty` total pieces. */
export function discountFor(qty: number, tiers: Tier[]) {
  return tiers.filter((t) => qty >= t.qty).reduce((d, t) => Math.max(d, t.discount), 0);
}

export const money = (n: number) => `$${n.toFixed(2)}`;

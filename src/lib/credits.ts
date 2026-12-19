import { admin } from "@/lib/supabase/admin";
import type { Agency } from "@/lib/session";

/** One credit pays for one fully designed business: artwork, mockups, proposal page and email. */
export const PLANS = [
  { key: "starter", name: "Starter", price: 49, credits: 100 },
  { key: "growth", name: "Growth", price: 149, credits: 400 },
  { key: "agency", name: "Agency", price: 399, credits: 1500 },
] as const;
export const TOPUP = { credits: 100, price: 60 };

export async function creditBalance(agencyId: string) {
  const { data } = await admin().from("credit_ledger").select("delta").eq("agency_id", agencyId);
  const rows = data ?? [];
  return {
    balance: rows.reduce((s, r) => s + r.delta, 0),
    used: -rows.filter((r) => r.delta < 0).reduce((s, r) => s + r.delta, 0),
  };
}

/** Takes one credit before artwork is made. Unlimited accounts are still metered, never blocked. */
export async function chargeCredit(agency: Agency & { credits_unlimited?: boolean }, prospectId: string, reason: "design" | "redo") {
  if (!agency.credits_unlimited) {
    const { balance } = await creditBalance(agency.id);
    if (balance < 1) throw new Error("Out of credits: add credits in Billing to design more businesses");
  }
  await admin().from("credit_ledger").insert({ agency_id: agency.id, prospect_id: prospectId, delta: -1, reason });
}

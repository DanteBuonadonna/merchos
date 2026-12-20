import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { TRIAL_CREDITS } from "@/lib/credits";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

export type Agency = {
  id: string;
  name: string;
  brand_color: string | null;
  logo_url: string | null;
  sender_name: string | null;
  sender_email: string | null;
  email_signature: string | null;
  postal_address: string | null;
  default_margin: number;
  shipping_per_unit: number;
  min_order_qty: number;
  printify_shop_id: string | null;
  credits_unlimited?: boolean;
  onboarded?: boolean;
  stripe_account_id?: string | null;
  stripe_charges_enabled?: boolean;
  logo_path?: string | null;
  slug?: string | null;
  custom_domain?: string | null;
  domain_verified?: boolean;
  site_enabled?: boolean;
  site_tagline?: string | null;
  pricing_set?: boolean;
  plan?: string;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  plan_status?: string | null;
  plan_renews_at?: string | null;
  plan_cancels?: boolean;
};

/**
 * Returns the signed-in user and their agency, creating the agency on first login.
 * Founder version: only emails listed in OWNER_EMAILS may sign in.
 */
export async function requireAgency() {
  const sb = await serverClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const email = (user.email ?? "").toLowerCase();
  // Locked by default: if OWNER_EMAILS is empty, nobody can get in.
  if (!env.allowSignups && !env.ownerEmails.includes(email)) redirect("/login?error=not_allowed");

  const db = admin();
  const { data: member } = await db.from("agency_members").select("agency_id").eq("user_id", user.id).maybeSingle();
  let agencyId = member?.agency_id as string | undefined;
  if (!agencyId) {
    const { data: ag, error } = await db
      .from("agencies")
      .insert({ name: "Regulars Supply Co.", sender_email: user.email, sender_name: user.user_metadata?.full_name ?? null })
      .select("id")
      .single();
    if (error) throw error;
    agencyId = ag.id as string;
    await db.from("agency_members").insert({ agency_id: agencyId, user_id: user.id, role: "owner" });
    // Every new studio starts with a free trial: 50 businesses, no card.
    await db.from("credit_ledger").insert({ agency_id: agencyId, delta: TRIAL_CREDITS, reason: "trial" });
  }
  const { data: agency } = await db.from("agencies").select("*").eq("id", agencyId).single();
  return { user, agency: agency as Agency };
}

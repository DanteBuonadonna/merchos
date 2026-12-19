"use server";
import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";

/** Records that a business was reached outside email (form, DM, phone, visit) and moves it to Contacted. */
export async function markContacted(prospectId: string, via: string) {
  const { agency } = await requireAgency();
  const db = admin();
  const { data: cur } = await db.from("prospects").select("stage").eq("id", prospectId).eq("agency_id", agency.id).single();
  if (!cur) return;
  await db.from("prospects").update({
    contacted_via: via, contacted_at: new Date().toISOString(),
    ...(["drafted", "designed"].includes(cur.stage) ? { stage: "sent" } : {}),
  }).eq("id", prospectId).eq("agency_id", agency.id);
  revalidatePath("/dashboard", "layout");
}

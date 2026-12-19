import { admin } from "@/lib/supabase/admin";

/** Throws away a prospect's artwork, designs and draft email so the art step runs again with the current style. */
export async function redoArtwork(agencyId: string, prospectIds: string[]) {
  const db = admin();
  if (!prospectIds.length) return 0;
  const { data: ps } = await db.from("prospects").select("id, brand, stage").eq("agency_id", agencyId).in("id", prospectIds);
  const todo = (ps ?? []).filter((p) => ["analyzed", "art_ready", "designed", "drafted"].includes(p.stage));
  const ids = todo.map((p) => p.id);
  if (!ids.length) return 0;
  await db.from("outreach_messages").delete().in("prospect_id", ids).neq("status", "sent");
  await db.from("designs").delete().in("prospect_id", ids);
  await db.from("assets").delete().in("prospect_id", ids);
  for (const p of todo) {
    const { art_briefs: _b, art_warnings: _w, ...brand } = (p.brand ?? {}) as Record<string, unknown>;
    void _b; void _w;
    brand.redo_count = Number(brand.redo_count ?? 0) + 1;
    await db.from("prospects").update({ brand, stage: "analyzed", error: null }).eq("id", p.id);
  }
  return ids.length;
}

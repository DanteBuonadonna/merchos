import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";

const Body = z.object({
  label: z.string().min(1).max(80),
  blueprint_id: z.number().int(),
  print_provider_id: z.number().int(),
  variant_ids: z.array(z.number().int()).min(1).max(100),
  position: z.string().min(1),
  x: z.number(), y: z.number(), scale: z.number(),
  dark_garment: z.boolean(),
});

export async function POST(req: Request) {
  const { agency } = await requireAgency();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid product" }, { status: 400 });
  const { error } = await admin().from("product_templates").insert({ ...parsed.data, agency_id: agency.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

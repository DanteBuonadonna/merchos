import { NextResponse } from "next/server";
import { z } from "zod";
import { admin } from "@/lib/supabase/admin";

const Body = z.object({ email: z.string().email().max(200), name: z.string().max(120).optional(), note: z.string().max(1000).optional() });

/** Request access while public sign-ups are closed. Saving twice is fine. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
  const { email, name, note } = parsed.data;
  const { error } = await admin().from("access_requests").insert({ email: email.toLowerCase(), name: name || null, note: note || null });
  if (error && !/duplicate/i.test(error.message)) return NextResponse.json({ error: "Couldn't save that. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

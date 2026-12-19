import { NextResponse } from "next/server";
import { z } from "zod";
import { acceptProposal } from "@/lib/core/orders";

const Body = z.object({
  items: z.array(z.object({ designId: z.string().uuid(), variantId: z.number().int(), qty: z.number().int().min(0).max(5000) })).min(1),
  ship: z.object({
    first_name: z.string().min(1), last_name: z.string().min(1), email: z.string().email(), phone: z.string().optional(),
    address1: z.string().min(1), address2: z.string().optional(), city: z.string().min(1), region: z.string().min(1),
    zip: z.string().min(3), country: z.string().length(2),
  }),
  signerName: z.string().min(2).max(120),
  agreeTerms: z.literal(true),
  logoAuthorized: z.literal(true),
  reorder: z.boolean().optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Please complete every required field" }, { status: 400 });
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    return NextResponse.json(await acceptProposal({ token, ...parsed.data, ip }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

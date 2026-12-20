import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { checkoutUrl, type PlanKey } from "@/lib/billing";
import { PLANS } from "@/lib/credits";
import { env } from "@/lib/env";

/** Form post from the Credits page: sends the studio to Stripe Checkout for a plan or a top-up. */
export async function POST(req: Request) {
  const { user, agency } = await requireAgency();
  const item = String((await req.formData()).get("item") ?? "");
  const back = `${env.appUrl}/dashboard/billing`;
  if (item !== "topup" && !PLANS.some((p) => p.key === item)) return NextResponse.redirect(back, 303);
  try {
    return NextResponse.redirect(await checkoutUrl(agency, user.email ?? agency.sender_email ?? "", item as PlanKey | "topup"), 303);
  } catch (e) {
    return NextResponse.redirect(`${back}?error=${encodeURIComponent((e as Error).message.slice(0, 200))}`, 303);
  }
}

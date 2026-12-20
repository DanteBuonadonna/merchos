import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { portalUrl } from "@/lib/billing";
import { env } from "@/lib/env";

/** Opens Stripe's billing page, where the studio switches plans, updates its card or cancels. */
export async function POST() {
  const { agency } = await requireAgency();
  try {
    return NextResponse.redirect(await portalUrl(agency), 303);
  } catch (e) {
    return NextResponse.redirect(`${env.appUrl}/dashboard/billing?error=${encodeURIComponent((e as Error).message.slice(0, 200))}`, 303);
  }
}

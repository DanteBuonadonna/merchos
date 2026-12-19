import { NextResponse } from "next/server";
import { requireAgency } from "@/lib/session";
import { admin } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { connectLink, accountStatus } from "@/lib/adapters/stripe";

/** GET ?start=1 sends the studio to Stripe's sign-up; Stripe sends them back here, and we save the status. */
export async function GET(req: Request) {
  const { agency } = await requireAgency();
  const url = new URL(req.url);
  const back = `${env.appUrl}/dashboard/settings#payments`;
  try {
    if (url.searchParams.get("start")) {
      const { accountId, url: next } = await connectLink({
        accountId: agency.stripe_account_id, email: agency.sender_email,
        returnUrl: `${env.appUrl}/api/stripe/connect`, refreshUrl: `${env.appUrl}/api/stripe/connect?start=1`,
      });
      if (accountId !== agency.stripe_account_id) await admin().from("agencies").update({ stripe_account_id: accountId }).eq("id", agency.id);
      return NextResponse.redirect(next);
    }
    if (agency.stripe_account_id) {
      const st = await accountStatus(agency.stripe_account_id);
      await admin().from("agencies").update({ stripe_charges_enabled: st.chargesEnabled }).eq("id", agency.id);
    }
    return NextResponse.redirect(back);
  } catch (e) {
    return NextResponse.redirect(`${back.replace("#payments", "")}?stripe_error=${encodeURIComponent((e as Error).message.slice(0, 200))}#payments`);
  }
}

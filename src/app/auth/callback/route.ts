import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase/server";
import { requireAgency } from "@/lib/session";
import { saveSecret } from "@/lib/crypto";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const sb = await serverClient();
    const { data } = await sb.auth.exchangeCodeForSession(code);
    const refresh = data.session?.provider_refresh_token;
    if (refresh) {
      const { agency } = await requireAgency();
      await saveSecret(agency.id, "google_refresh_token", refresh);
    }
  }
  return NextResponse.redirect(new URL("/dashboard", url.origin));
}

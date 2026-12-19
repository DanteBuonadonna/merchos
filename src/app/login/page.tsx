"use client";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import Logo, { RegMark } from "@/components/Logo";

const STEPS = ["Find businesses doing well", "Design merch with their branding", "Put it on real products", "Send the proposal and invoice"];

export default function Login() {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => setBlocked(window.location.search.includes("not_allowed")), []);
  const signIn = async () => {
    await browserClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        // gmail.send lets the app send your approved emails from your own inbox
        scopes: "https://www.googleapis.com/auth/gmail.send",
        queryParams: { access_type: "offline", prompt: "consent" },
      },
    });
  };
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_480px]">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:grid lg:content-between">
        <Logo className="text-white" />
        <RegMark size={560} dot="currentColor" className="pointer-events-none absolute -top-24 -right-48 text-white/[0.06]" />
        <ol className="relative grid max-w-md gap-5">
          {STEPS.map((s, i) => (
            <li key={s} className="grid grid-cols-[28px_1fr] items-baseline gap-3">
              <span className="figure text-sm text-cyan">{i + 1}</span>
              <span className="display text-2xl font-semibold">{s}</span>
            </li>
          ))}
        </ol>
        <p className="relative text-sm text-white/50">Merch for local businesses, made and pitched automatically.</p>
      </section>
      <section className="grid place-items-center bg-white p-8">
        <div className="grid w-full max-w-sm gap-6">
          <Logo className="lg:hidden" />
          <div className="grid gap-2">
            <h1 className="h-page">Sign in</h1>
            <p className="hint">Use the Google account you send outreach from.</p>
          </div>
          {blocked && <p className="rounded-md border border-bad/30 bg-bad/5 p-3 text-sm text-bad">That Google account doesn&apos;t have access. Ask the owner to add it.</p>}
          <button onClick={signIn} className="btn-ink w-full">Continue with Google</button>
          <p className="text-xs leading-relaxed text-ink-3">Google will ask to let MerchOS send email from your account. Nothing is sent until you approve each message.</p>
        </div>
      </section>
    </main>
  );
}

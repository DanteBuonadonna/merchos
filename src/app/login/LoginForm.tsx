"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

/** Google sign-in; while sign-ups are closed, people who aren't on the list can request access. */
export default function LoginForm({ allowSignups, blocked, start }: { allowSignups: boolean; blocked: boolean; start: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "request">(blocked || (start && !allowSignups) ? "request" : "signin");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");

  // Already signed in? Go straight to the dashboard.
  useEffect(() => {
    browserClient().auth.getSession().then(({ data }) => { if (data.session && !blocked) router.replace("/dashboard"); });
  }, [router, blocked]);

  const signIn = async () => {
    setState("busy");
    await browserClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        // gmail.send lets the app send emails you approve from your own inbox
        scopes: "https://www.googleapis.com/auth/gmail.send",
        queryParams: { access_type: "offline", prompt: "consent" },
      },
    });
  };
  const request = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setState("busy");
    setError("");
    const fd = new FormData(e.currentTarget);
    const r = await fetch("/api/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(fd)) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setState("sent"); else { setError(j.error ?? "Something went wrong"); setState("idle"); }
  };

  if (mode === "request") {
    return state === "sent" ? (
      <div className="grid gap-3">
        <h1 className="display text-5xl">You&apos;re on the list</h1>
        <p className="text-ink-2">We&apos;re opening MerchOS to new studios in small groups. We&apos;ll email you when your spot is ready, with your 50 free businesses.</p>
        <Link href="/" className="btn-ghost justify-self-start">Back to the homepage</Link>
      </div>
    ) : (
      <form onSubmit={request} className="grid gap-5">
        <div className="grid gap-2">
          <h1 className="display text-5xl">Get early access</h1>
          <p className="text-ink-2">{blocked ? "That Google account isn't set up yet. " : ""}We&apos;re letting new studios in a few at a time. Leave your email and we&apos;ll send your invite.</p>
        </div>
        <label className="label">Email<input name="email" type="email" required className="input" placeholder="you@yourstudio.com" /></label>
        <label className="label">Name<input name="name" className="input" /></label>
        <label className="label">What do you sell, or want to? (optional)<textarea name="note" rows={2} className="input" placeholder="Merch for bars and gyms around Philly" /></label>
        {error && <p className="text-sm text-bad" role="alert">{error}</p>}
        <button disabled={state === "busy"} className="btn-primary">{state === "busy" ? "Saving" : "Request access"}</button>
        <button type="button" onClick={() => setMode("signin")} className="text-sm font-medium text-ink-2 hover:text-ink">Already have access? Sign in</button>
      </form>
    );
  }
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="display text-5xl">{start ? "Start free" : "Welcome back"}</h1>
        <p className="text-ink-2">{start ? "Sign in with Google to get 50 businesses free. No card needed." : "Sign in with the Google account you send outreach from."}</p>
      </div>
      <button onClick={signIn} disabled={state === "busy"} className="btn-ink min-h-12 w-full text-base">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        {state === "busy" ? "Opening Google" : "Continue with Google"}
      </button>
      <p className="text-xs leading-relaxed text-ink-3">Google will ask to let MerchOS send email from your account. Nothing is sent until you approve each message. By continuing you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>
      {!allowSignups && <button onClick={() => setMode("request")} className="text-sm font-medium text-ink-2 hover:text-ink">New here? Request access</button>}
    </div>
  );
}

"use client";
import { browserClient } from "@/lib/supabase/browser";

export default function Login() {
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
    <main className="grid min-h-screen place-items-center bg-[var(--brand)] p-6">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8">
        <h1 className="text-3xl font-extrabold tracking-tight">MerchOS</h1>
        <p className="mt-2 text-neutral-600">Find businesses, design their merch, and send the proposal, all in one place.</p>
        {typeof window !== "undefined" && window.location.search.includes("not_allowed") && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">That Google account isn&apos;t allowed. Add it to OWNER_EMAILS in Vercel.</p>
        )}
        <button onClick={signIn} className="btn-primary mt-6 w-full">Continue with Google</button>
        <p className="mt-3 text-xs text-neutral-500">You&apos;ll be asked to let MerchOS send email from your account. Nothing is sent until you approve it.</p>
      </div>
    </main>
  );
}

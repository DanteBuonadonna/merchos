import Link from "next/link";
import type { Metadata } from "next";
import { env } from "@/lib/env";
import Logo, { RegMark } from "@/components/Logo";
import { DEMO_BRANDS, Emblem, Tee } from "@/components/site/Emblem";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · MerchOS" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; start?: string }> }) {
  const { error, start } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_520px]">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:grid lg:content-between">
        <Link href="/" aria-label="MerchOS home"><Logo className="text-white" /></Link>
        <RegMark size={640} dot="currentColor" className="pointer-events-none absolute -top-40 -right-56 text-white/[0.05]" />
        <div className="relative grid max-w-xl gap-8">
          <div className="grid w-72 gap-3 rounded-xl bg-white p-4 text-ink shadow-2xl [animation:rise_.8s_ease-out]">
            <Tee><div className="[animation:ink-in_1.6s_.3s_cubic-bezier(.6,0,.2,1)_both]"><Emblem b={DEMO_BRANDS[0]} id="login" className="w-full" /></div></Tee>
            <div className="flex items-center justify-between text-xs"><b>{DEMO_BRANDS[0].name}</b><span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-ok" />Proposal opened</span></div>
          </div>
          <p className="display text-6xl leading-[0.9]">Find the bar.<br />Design the shirt.<br /><span className="text-cyan">Send the deal.</span></p>
        </div>
        <p className="relative text-sm text-white/50">Merch for local businesses, designed and pitched automatically.</p>
      </section>
      <section className="grid place-items-center bg-white p-8">
        <div className="grid w-full max-w-sm gap-8">
          <Link href="/" className="lg:hidden" aria-label="MerchOS home"><Logo /></Link>
          <LoginForm allowSignups={env.allowSignups} blocked={error === "not_allowed"} start={!!start} />
        </div>
      </section>
    </main>
  );
}

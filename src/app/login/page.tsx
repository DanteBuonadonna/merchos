import Link from "next/link";
import type { Metadata } from "next";
import { env } from "@/lib/env";
import Logo, { RegMark } from "@/components/Logo";
import { DEMO } from "@/components/site/demo";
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
          <div className="grid w-80 overflow-hidden rounded-xl bg-white text-ink shadow-2xl [animation:rise_.8s_ease-out]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO[5].img} alt={`${DEMO[5].name} tee`} className="aspect-square w-full object-cover" />
            <div className="flex items-center justify-between p-3 text-xs"><b>{DEMO[5].name}</b><span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-ok" />Proposal opened</span></div>
          </div>
          <p className="display text-6xl leading-[0.9]">Find the business.<br />Design the merch.<br /><span className="text-cyan">Send the deal.</span></p>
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

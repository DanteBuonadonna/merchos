"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { TourStop } from "@/lib/tour";

/** Shown while the guided tour is running (?tour=N in the address): explains the page you're on. */
export default function TourCard({ stops }: { stops: TourStop[] }) {
  const n = Number(useSearchParams().get("tour"));
  if (!n || n > stops.length) return null;
  const stop = stops[n - 1];
  const go = (i: number) => {
    const s = stops[i - 1];
    const [path, hash] = s.href.split("#");
    return `${path}?tour=${i}${hash ? `#${hash}` : ""}`;
  };
  return (
    <aside role="dialog" aria-label={`Tour: ${stop.title}`}
      className="fixed inset-x-3 bottom-3 z-50 grid gap-3 rounded-lg border border-ink bg-white p-5 shadow-[0_8px_30px_rgba(27,31,36,0.18)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[380px]">
      <div className="flex items-center justify-between text-xs text-ink-3">
        <span>Tour, {n} of {stops.length}</span>
        <Link href="/dashboard/welcome" className="font-medium hover:text-ink">Close</Link>
      </div>
      <h2 className="display text-xl">{stop.title}</h2>
      <p className="text-sm leading-relaxed text-ink-2">{stop.body}</p>
      <div className="h-1 overflow-hidden rounded-full bg-steel-2"><div className="h-full bg-cyan" style={{ width: `${(n / stops.length) * 100}%` }} /></div>
      <div className="flex justify-between gap-2">
        {n > 1 ? <Link href={go(n - 1)} className="btn-ghost btn-sm">Back</Link> : <span />}
        {n < stops.length
          ? <Link href={go(n + 1)} className="btn-primary btn-sm">Next: {stops[n].title}</Link>
          : <Link href="/dashboard/welcome?toured=1" className="btn-primary btn-sm">Finish the tour</Link>}
      </div>
    </aside>
  );
}

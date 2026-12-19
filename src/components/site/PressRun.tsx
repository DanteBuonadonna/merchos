"use client";
import { useEffect, useState } from "react";
import { DEMO_BRANDS, Emblem, Tee } from "@/components/site/Emblem";

const STAGES = [
  { label: "Found", dot: "bg-ink-3" },
  { label: "Reading site", dot: "bg-ink-3" },
  { label: "Designing", dot: "bg-cyan animate-pulse" },
  { label: "Products made", dot: "bg-cyan" },
  { label: "Ready to send", dot: "bg-warn" },
  { label: "Proposal opened", dot: "bg-ok" },
];

/**
 * The hero demo: a small, live-looking version of the app. Each business moves through the
 * pipeline on its own schedule while the selected one's shirt prints itself.
 */
export default function PressRun() {
  const [t, setT] = useState(9);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setT((x) => x + 1), 1400);
    return () => clearInterval(id);
  }, []);
  const stageOf = (i: number) => Math.min(STAGES.length - 1, Math.max(0, ((t + i * 3) % 14) - 2));
  const focus = Math.floor(t / 5) % DEMO_BRANDS.length;
  const b = DEMO_BRANDS[focus];
  const ready = DEMO_BRANDS.filter((_, i) => stageOf(i) >= 4).length;

  return (
    <div className="relative grid overflow-hidden rounded-xl border border-white/10 bg-white text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] md:grid-cols-[1.25fr_1fr]">
      <div className="grid content-start gap-3 border-b border-line p-4 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-ink-3">Campaign</div>
            <div className="text-sm font-semibold">Local favorites, East Coast</div>
          </div>
          <span className="figure rounded bg-warn/10 px-2 py-0.5 text-sm text-warn">{ready} ready</span>
        </div>
        <div className="flex h-2 gap-[2px] overflow-hidden rounded-sm bg-steel-2">
          {[0, 1, 2, 3, 4].map((g) => {
            const n = DEMO_BRANDS.filter((_, i) => [[0, 1], [2, 3], [4], [5], []][g].includes(stageOf(i))).length;
            return n ? <div key={g} className="transition-all duration-700" style={{ flexGrow: n, background: ["var(--color-ink-3)", "var(--color-cyan)", "var(--color-warn)", "var(--color-ok)", ""][g] }} /> : null;
          })}
        </div>
        <ul className="grid">
          {DEMO_BRANDS.map((x, i) => {
            const s = STAGES[stageOf(i)];
            return (
              <li key={x.name} className={`flex items-center justify-between gap-3 rounded-md px-2 py-2 text-[13px] transition-colors ${i === focus ? "bg-cyan-wash" : ""}`}>
                <span className="grid">
                  <span className="font-semibold">{x.name}</span>
                  <span className="text-[11px] text-ink-3">{x.town}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-ink-2"><span className={`size-1.5 rounded-full ${s.dot}`} />{s.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="relative grid content-start gap-2 bg-steel p-4">
        <div className="flex items-center justify-between text-[11px] text-ink-3"><span>Heavyweight tee, full front</span><span className="figure text-sm text-ink">from $17.99</span></div>
        <div key={focus} className="[animation:rise_.6s_ease-out]">
          <Tee><div className="[animation:ink-in_1.4s_cubic-bezier(.6,0,.2,1)_both]"><Emblem b={b} id={`hero-${focus}`} className="w-full" /></div></Tee>
        </div>
        <div key={`toast-${focus}`} className="absolute right-3 bottom-3 left-3 flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-[12px] shadow-sm [animation:rise_.5s_.9s_ease-out_both]">
          <span className="size-1.5 rounded-full bg-ok" />
          <span><b>{b.name}</b> opened their proposal</span>
        </div>
      </div>
    </div>
  );
}

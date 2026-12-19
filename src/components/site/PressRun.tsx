"use client";
import { useEffect, useState } from "react";
import { DEMO } from "@/components/site/demo";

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
 * pipeline on its own schedule while the selected one's merch comes off the press.
 */
export default function PressRun() {
  const [t, setT] = useState(9);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setT((x) => x + 1), 1400);
    return () => clearInterval(id);
  }, []);
  const stageOf = (i: number) => Math.min(STAGES.length - 1, Math.max(0, ((t + i * 3) % 14) - 2));
  const focus = Math.floor(t / 5) % DEMO.length;
  const d = DEMO[focus];
  const ready = DEMO.filter((_, i) => stageOf(i) >= 4).length;

  return (
    <div className="relative grid overflow-hidden rounded-xl border border-white/10 bg-white text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] md:grid-cols-[1.1fr_1fr]">
      <div className="grid content-start gap-3 border-b border-line p-4 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-ink-3">Campaign</div>
            <div className="text-sm font-semibold">Local favorites, East Coast</div>
          </div>
          <span className="figure rounded bg-warn/10 px-2 py-0.5 text-sm text-warn">{ready} ready</span>
        </div>
        <div className="flex h-2 gap-[2px] overflow-hidden rounded-sm bg-steel-2">
          {[[0, 1], [2, 3], [4], [5]].map((g, k) => {
            const n = DEMO.filter((_, i) => g.includes(stageOf(i))).length;
            return n ? <div key={k} className="transition-all duration-700" style={{ flexGrow: n, background: ["var(--color-ink-3)", "var(--color-cyan)", "var(--color-warn)", "var(--color-ok)"][k] }} /> : null;
          })}
        </div>
        <ul className="grid">
          {DEMO.map((x, i) => {
            const s = STAGES[stageOf(i)];
            return (
              <li key={x.name} className={`flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-[13px] transition-colors duration-500 ${i === focus ? "bg-cyan-wash" : ""}`}>
                <span className="grid min-w-0">
                  <span className="truncate font-semibold">{x.name}</span>
                  <span className="text-[11px] text-ink-3">{x.kind}, {x.town}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[12px] text-ink-2"><span className={`size-1.5 rounded-full ${s.dot}`} />{s.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="relative min-h-[340px] overflow-hidden bg-[#dfe5ea]">
        <div key={focus} className="absolute inset-0 [animation:rise_.6s_ease-out]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.img} alt={`${d.name} merch`} className="h-full w-full object-cover" />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3 text-[11px]">
            <span className="rounded-full bg-white/85 px-2 py-0.5 text-ink-2 backdrop-blur">{d.product}</span>
            <span className="figure rounded-full bg-white/85 px-2 py-0.5 text-sm text-ink backdrop-blur">from {d.price}</span>
          </div>
        </div>
        <div key={`toast-${focus}`} className="absolute right-3 bottom-3 left-3 flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-[12px] shadow-sm [animation:rise_.5s_.9s_ease-out_both]">
          <span className="size-1.5 rounded-full bg-ok" />
          <span><b>{d.name}</b> opened their proposal</span>
        </div>
      </div>
    </div>
  );
}

"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const WORKERS = 4; // businesses designed at the same time
const RETRYABLE = /429|rate|quota|overloaded|timeout|503|502|fetch failed|ECONNRESET/i;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Finds businesses, then runs several of them through the pipeline at once.
 * Rate-limit errors wait and retry; other errors are saved on that business and the rest carry on.
 */
export default function RunPanel({ campaignId, prospectIds, hasProspects, maxBatch }: { campaignId: string; prospectIds: string[]; hasProspects: boolean; maxBatch: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const stop = useRef(false);

  const discover = async () => {
    setBusy(true);
    setStatus("Searching Google for businesses");
    const r = await fetch(`/api/campaigns/${campaignId}/discover`, { method: "POST" });
    const j = await r.json().catch(() => ({ error: "Search failed" }));
    setStatus(r.ok ? `Found ${j.kept} businesses that pass the filters` : j.error);
    setBusy(false);
    router.refresh();
  };

  const runOne = async (id: string): Promise<string | null> => {
    for (let step = 0, tries = 0; step < 16 && !stop.current; ) {
      const r = await fetch(`/api/prospects/${id}/advance`, { method: "POST" }).catch(() => null);
      const j = r ? await r.json().catch(() => ({ error: `Server error ${r.status}` })) : { error: "fetch failed" };
      if (!r?.ok) {
        if (RETRYABLE.test(j.error ?? "") && tries < 4) { tries++; await wait(15000 * tries); continue; }
        return j.error ?? "Failed";
      }
      tries = 0;
      step++;
      if (["drafted", "skipped"].includes(j.stage)) return null;
    }
    return null;
  };

  const run = async () => {
    stop.current = false;
    setBusy(true);
    setDone(0);
    setTotal(prospectIds.length);
    setStatus("Running");
    const queue = [...prospectIds];
    let fatal = "";
    const worker = async () => {
      while (queue.length && !stop.current && !fatal) {
        const id = queue.shift()!;
        const err = await runOne(id);
        if (err && /credits|cap|Settings/i.test(err)) { fatal = err; stop.current = true; }
        setDone((d) => d + 1);
        router.refresh();
      }
    };
    await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, worker));
    setStatus(fatal || (stop.current ? "Stopped" : "Done. Everything that's ready is in Outreach."));
    setBusy(false);
    router.refresh();
  };

  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="panel flex flex-wrap items-center gap-4 p-4">
      {!hasProspects ? (
        <button disabled={busy} onClick={discover} className="btn-primary">{busy ? "Searching" : "Find businesses"}</button>
      ) : busy && total ? (
        <button onClick={() => { stop.current = true; setStatus("Stopping after the current step"); }} className="btn-ghost">Stop</button>
      ) : (
        <>
          <button disabled={busy || !prospectIds.length} onClick={run} className="btn-primary">
            {prospectIds.length ? `Design ${prospectIds.length} ${prospectIds.length === 1 ? "business" : "businesses"}` : "Everything is designed"}
          </button>
          <button disabled={busy} onClick={discover} className="btn-ghost">Find more</button>
        </>
      )}
      <div className="grid min-w-48 flex-1 gap-1.5">
        {busy && total > 0 && (
          <div className="h-1.5 overflow-hidden rounded-full bg-steel-2"><div className="h-full bg-cyan transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
        )}
        <p className="text-sm text-ink-2" aria-live="polite">
          {busy && total ? `${done} of ${total} done · ${WORKERS} at a time · keep this tab open` : status || `Up to ${maxBatch} businesses per search. Each designed business uses 1 credit.`}
        </p>
      </div>
    </div>
  );
}

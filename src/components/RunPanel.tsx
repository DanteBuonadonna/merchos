"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const WORKERS = 4; // businesses designed at the same time
const RETRYABLE = /429|rate|quota|overloaded|timeout|503|502|fetch failed|ECONNRESET/i;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Finds businesses, then runs several of them through the pipeline at once.
 * Rate-limit errors wait and retry; other errors are saved on that business and the rest carry on.
 */
type Batch = { state: string; count: number; submitted_at: string; collected?: boolean; error?: string } | null;
const FAILED = ["JOB_STATE_FAILED", "JOB_STATE_CANCELLED", "JOB_STATE_EXPIRED"];

export default function RunPanel({ campaignId, prospectIds, hasProspects, maxBatch, batch: initialBatch }: { campaignId: string; prospectIds: string[]; hasProspects: boolean; maxBatch: number; batch: Batch }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const stop = useRef(false);
  const [batch, setBatch] = useState<Batch>(initialBatch);
  const waiting = !!batch && !batch.collected && !FAILED.includes(batch.state);

  const checkBatch = useCallback(async () => {
    const r = await fetch(`/api/campaigns/${campaignId}/overnight`);
    const j = await r.json().catch(() => ({}));
    if (j.batch) setBatch(j.batch);
    if (j.batch?.collected) { setStatus(`${j.batch.count} artworks are back. Press Finish designs; they're already paid for.`); router.refresh(); }
    else if (j.error) setStatus(j.error);
  }, [campaignId, router]);

  // While an overnight batch is out, look for it now and every few minutes.
  useEffect(() => {
    if (!waiting) return;
    checkBatch();
    const t = setInterval(checkBatch, 180_000);
    return () => clearInterval(t);
  }, [waiting, checkBatch]);

  const discover = async () => {
    setBusy(true);
    setStatus("Searching Google for businesses");
    const r = await fetch(`/api/campaigns/${campaignId}/discover`, { method: "POST" });
    const j = await r.json().catch(() => ({ error: "Search failed" }));
    setStatus(r.ok ? `Found ${j.kept} businesses that pass the filters` : j.error);
    setBusy(false);
    router.refresh();
  };

  const runOne = async (id: string, prep = false): Promise<string | null> => {
    for (let step = 0, tries = 0; step < 16 && !stop.current; ) {
      const r = await fetch(`/api/prospects/${id}/advance${prep ? "?prep=1" : ""}`, { method: "POST" }).catch(() => null);
      const j = r ? await r.json().catch(() => ({ error: `Server error ${r.status}` })) : { error: "fetch failed" };
      if (!r?.ok) {
        if (RETRYABLE.test(j.error ?? "") && tries < 4) { tries++; await wait(15000 * tries); continue; }
        return j.error ?? "Failed";
      }
      tries = 0;
      step++;
      if (["drafted", "skipped", "prepared"].includes(j.stage)) return null;
    }
    return null;
  };

  const run = async (overnight = false) => {
    stop.current = false;
    setBusy(true);
    setDone(0);
    setTotal(prospectIds.length);
    setStatus(overnight ? "Reading sites and writing art briefs" : "Running");
    const queue = [...prospectIds];
    let fatal = "";
    const worker = async () => {
      while (queue.length && !stop.current && !fatal) {
        const id = queue.shift()!;
        const err = await runOne(id, overnight);
        if (err && /credits|cap|Settings/i.test(err)) { fatal = err; stop.current = true; }
        setDone((d) => d + 1);
        router.refresh();
      }
    };
    await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, worker));
    if (overnight && !fatal && !stop.current) {
      setStatus("Sending the artwork to Google");
      const r = await fetch(`/api/campaigns/${campaignId}/overnight`, { method: "POST" });
      const j = await r.json().catch(() => ({ error: "Could not queue the batch" }));
      if (r.ok) { setBatch(j.batch); setStatus(""); } else setStatus(j.error);
    } else {
      setStatus(fatal || (stop.current ? "Stopped" : "Done. Everything that's ready is in Outreach."));
    }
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
      ) : waiting ? (
        <button onClick={checkBatch} className="btn-ghost">Check overnight batch</button>
      ) : (
        <>
          <button disabled={busy || !prospectIds.length} onClick={() => run(false)} className="btn-primary">
            {!prospectIds.length ? "Everything is designed" : batch?.collected ? "Finish designs" : `Design ${prospectIds.length} now`}
          </button>
          {!!prospectIds.length && !batch?.collected && (
            <button disabled={busy} onClick={() => run(true)} className="btn-ghost" title="Artwork is drawn by Google's batch service at half price. Usually back within the hour, always within 24 hours.">Design overnight, half price</button>
          )}
          <button disabled={busy} onClick={discover} className="btn-ghost">Find more</button>
        </>
      )}
      <div className="grid min-w-48 flex-1 gap-1.5">
        {busy && total > 0 && (
          <div className="h-1.5 overflow-hidden rounded-full bg-steel-2"><div className="h-full bg-cyan transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
        )}
        <p className="text-sm text-ink-2" aria-live="polite">
          {busy && total
            ? `${done} of ${total} done · ${WORKERS} at a time · keep this tab open`
            : status || (waiting
              ? `${batch!.count} artworks are with Google at half price, sent ${new Date(batch!.submitted_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}. Usually back within the hour, always within 24 hours. You can close this tab.`
              : batch && FAILED.includes(batch.state)
                ? "The overnight batch didn't finish. Design now, or queue it again."
                : `Up to ${maxBatch} businesses per search. Each designed business uses 1 credit.`)}
        </p>
      </div>
    </div>
  );
}

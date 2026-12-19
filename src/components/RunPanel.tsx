"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Runs discovery, then walks each prospect through the pipeline one step at a time. */
export default function RunPanel({ campaignId, prospectIds, hasProspects }: { campaignId: string; prospectIds: string[]; hasProspects: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const say = (s: string) => setLog((l) => [s, ...l].slice(0, 8));

  const discover = async () => {
    setBusy(true);
    say("Searching Google for businesses…");
    const r = await fetch(`/api/campaigns/${campaignId}/discover`, { method: "POST" });
    const j = await r.json();
    say(r.ok ? `Found ${j.kept} businesses that pass the filters` : `Error: ${j.error}`);
    setBusy(false);
    router.refresh();
  };

  const run = async () => {
    setBusy(true);
    for (const [i, id] of prospectIds.entries()) {
      for (let step = 0; step < 16; step++) {
        const r = await fetch(`/api/prospects/${id}/advance`, { method: "POST" });
        const j = await r.json();
        if (!r.ok) { say(`#${i + 1}: ${j.error}`); if (/cap|Settings/.test(j.error)) { setBusy(false); router.refresh(); return; } break; }
        say(`#${i + 1} of ${prospectIds.length}: ${j.stage === "making art" ? "designing artwork…" : j.stage}`);
        if (["drafted", "skipped"].includes(j.stage)) break;
      }
      router.refresh();
    }
    say("Done. Open each prospect to review the designs and email.");
    setBusy(false);
  };

  return (
    <div className="card flex flex-wrap items-center gap-3">
      {!hasProspects ? (
        <button disabled={busy} onClick={discover} className="btn-primary">Find businesses</button>
      ) : (
        <>
          <button disabled={busy || !prospectIds.length} onClick={run} className="btn-primary">
            {prospectIds.length ? `Design and draft for ${prospectIds.length} prospects` : "All prospects are drafted"}
          </button>
          <button disabled={busy} onClick={discover} className="btn-ghost">Find more</button>
        </>
      )}
      <div className="min-w-0 flex-1 text-sm text-neutral-600">{log.map((l, i) => <div key={i} className={i ? "opacity-60" : ""}>{l}</div>)}</div>
    </div>
  );
}

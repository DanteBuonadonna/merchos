"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Art = { kind: "mark_light" | "feature_light"; label: string; current?: string; candidate?: { url: string; instructions: string } };
type Request = { id: string; notes: string; name: string | null; files: { path: string; url: string }[]; created_at: string };
type Props = {
  prospectId: string;
  arts: Art[];
  requests: Request[];
  applyVersion: (kind: string) => Promise<void>;
  discardVersion: (kind: string) => Promise<void>;
  closeRequest: (id: string, status: "done" | "dismissed") => Promise<void>;
};

/**
 * Edit artwork the way Nano Banana works: the current art plus any reference images go in,
 * with instructions. The result is a new version to compare and accept; nothing changes until you do.
 */
export default function ArtEditor({ prospectId, arts, requests, applyVersion, discardVersion, closeRequest }: Props) {
  const router = useRouter();
  const [kind, setKind] = useState<Art["kind"]>(arts[0]?.kind ?? "mark_light");
  const [text, setText] = useState("");
  const [paths, setPaths] = useState<{ path: string; url: string }[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"" | "making" | "using">("");
  const [error, setError] = useState("");
  const art = arts.find((a) => a.kind === kind);

  const fromRequest = (r: Request) => { setText(r.notes); setPaths(r.files.slice(0, 4)); setFiles([]); };

  const make = async () => {
    setBusy("making");
    setError("");
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("instructions", text);
    paths.forEach((p) => fd.append("paths", p.path));
    files.forEach((f) => fd.append("files", f));
    const r = await fetch(`/api/prospects/${prospectId}/revise`, { method: "POST", body: fd });
    const j = await r.json().catch(() => ({ error: "Something went wrong" }));
    if (!r.ok) setError(j.error);
    setBusy("");
    router.refresh();
  };

  return (
    <div className="grid gap-5">
      {!!requests.length && (
        <div className="grid gap-3">
          {requests.map((r) => (
            <div key={r.id} className="panel grid gap-3 border-l-4 border-l-warn p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">{r.name ? `${r.name} asked for changes` : "Change request from the business"}</span>
                <span className="text-ink-3">{new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{r.notes}</p>
              {!!r.files.length && (
                <div className="flex flex-wrap gap-2">
                  {r.files.map((f) => (
                    <a key={f.path} href={f.url} target="_blank" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.url} alt="Upload from the business" className="size-20 rounded-md border border-line bg-white object-contain" />
                    </a>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button onClick={() => fromRequest(r)} className="btn-ink btn-sm">Use in the editor</button>
                <button onClick={() => closeRequest(r.id, "done")} className="btn-ghost btn-sm">Mark done</button>
                <button onClick={() => closeRequest(r.id, "dismissed")} className="btn-ghost btn-sm">Dismiss</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel grid gap-4 p-5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Artwork to change">
          {arts.map((a) => (
            <button key={a.kind} role="tab" aria-selected={a.kind === kind} onClick={() => setKind(a.kind)}
              className={`rounded-md border px-3 py-1.5 text-sm font-semibold ${a.kind === kind ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2 hover:border-ink-3"}`}>{a.label}</button>
          ))}
        </div>

        <div className={`grid gap-4 ${art?.candidate ? "sm:grid-cols-2" : "sm:grid-cols-[200px_1fr]"}`}>
          <figure className="grid gap-1.5">
            <div className="proof rounded-sm border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {art?.current && <img src={art.current} alt={`Current ${art.label}`} className="aspect-square w-full object-contain" />}
            </div>
            <figcaption className="text-xs text-ink-3">Current</figcaption>
          </figure>
          {art?.candidate ? (
            <figure className="grid gap-1.5">
              <div className="proof rounded-sm border-2 border-cyan">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={art.candidate.url} alt={`New ${art.label}`} className="aspect-square w-full object-contain" />
              </div>
              <figcaption className="text-xs text-ink-3">New version: {art.candidate.instructions}</figcaption>
              <div className="flex flex-wrap gap-2">
                <button disabled={!!busy} onClick={async () => { setBusy("using"); await applyVersion(kind); setBusy(""); }} className="btn-primary btn-sm">{busy === "using" ? "Saving" : "Use this version"}</button>
                <button disabled={!!busy} onClick={() => discardVersion(kind)} className="btn-ghost btn-sm">Discard</button>
              </div>
            </figure>
          ) : (
            <div className="grid content-start gap-3">
              <label className="label">What should change?
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="input"
                  placeholder="Use the logo I attached instead of the oars. Keep the green. Change the bottom line to EST. 1987." />
              </label>
              <label className="label">Reference images (their logo, photos, examples)
                <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/heic" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 4))}
                  className="input file:mr-3 file:rounded file:border-0 file:bg-steel file:px-3 file:py-1 file:text-sm file:font-semibold" />
              </label>
              {(!!paths.length || !!files.length) && (
                <div className="flex flex-wrap gap-2">
                  {paths.map((p) => (
                    <button key={p.path} onClick={() => setPaths(paths.filter((x) => x !== p))} title="Remove" className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt="Reference" className="size-16 rounded-md border border-line bg-white object-contain" />
                    </button>
                  ))}
                  {files.map((f) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={f.name + f.size} src={URL.createObjectURL(f)} alt={f.name} className="size-16 rounded-md border border-line bg-white object-contain" />
                  ))}
                </div>
              )}
              {error && <p className="text-sm text-bad" role="alert">{error}</p>}
              <button disabled={!!busy || text.trim().length < 3} onClick={make} className="btn-primary justify-self-start">
                {busy === "making" ? "Drawing the new version, about 20 seconds" : "Make new version"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

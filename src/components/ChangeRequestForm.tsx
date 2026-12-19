"use client";
import { useState } from "react";

/** On the proposal page: the business describes changes and can upload its logo or examples. */
export default function ChangeRequestForm({ token }: { token: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setState("sending");
    const fd = new FormData(e.currentTarget);
    fd.delete("files");
    files.forEach((f) => fd.append("files", f));
    const r = await fetch(`/api/proposals/${token}/changes`, { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setState("sent"); else { setError(j.error ?? "Something went wrong. Try again."); setState("idle"); }
  };

  if (state === "sent") {
    return (
      <div className="panel grid gap-2 p-6">
        <h2 className="display text-xl">Got it</h2>
        <p className="text-ink-2">We&apos;ll make a new version with your changes and send it to you, usually within a day.</p>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="grid gap-5 border-t border-line pt-10">
      <div className="grid gap-1">
        <h2 className="display text-2xl">Want changes?</h2>
        <p className="text-ink-2">Tell us what to change: colors, wording, a different idea. Upload your logo or anything you&apos;d like us to work from.</p>
      </div>
      <label className="label">What would you like changed?
        <textarea name="notes" required minLength={3} rows={4} className="input" placeholder="Use our real logo on the chest, make the back graphic navy and add our opening year, 1987." />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">Your name (optional)<input name="name" className="input" /></label>
        <label className="label">Images (up to 5, 10 MB each)
          <input type="file" accept="image/png,image/jpeg,image/webp,image/heic" multiple className="input file:mr-3 file:rounded file:border-0 file:bg-steel file:px-3 file:py-1 file:text-sm file:font-semibold"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
        </label>
      </div>
      {!!files.length && (
        <div className="flex flex-wrap gap-2">
          {files.map((f) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={f.name + f.size} src={URL.createObjectURL(f)} alt={f.name} className="size-20 rounded-md border border-line bg-white object-contain" />
          ))}
        </div>
      )}
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <button disabled={state === "sending"} className="btn-ghost justify-self-start">{state === "sending" ? "Sending" : "Send change request"}</button>
    </form>
  );
}

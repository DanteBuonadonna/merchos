"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** After artwork changes: rebuilds the products, proposal and messages for one business. */
export default function RebuildButton({ prospectId }: { prospectId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "running" | "error">("idle");
  const [msg, setMsg] = useState("");
  const run = async () => {
    setState("running");
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`/api/prospects/${prospectId}/advance`, { method: "POST" });
      const j = await r.json().catch(() => ({ error: "Failed" }));
      if (!r.ok) { setState("error"); setMsg(j.error); router.refresh(); return; }
      if (["drafted", "sent", "accepted", "paid"].includes(j.stage)) break;
    }
    setState("idle");
    setMsg("Products rebuilt. The proposal link stays the same, so they can just refresh it.");
    router.refresh();
  };
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-cyan p-4">
      <p className="text-sm">{msg || "Artwork changed. Rebuild the products so the proposal shows the new version."}</p>
      <button disabled={state === "running"} onClick={run} className="btn-primary btn-sm">{state === "running" ? "Rebuilding, about a minute" : "Rebuild products"}</button>
    </div>
  );
}

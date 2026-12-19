"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Msg = { id: string; subject: string; body: string; status: string; to_email: string | null; sent_at: string | null };

export default function EmailEditor({ message, defaultTo }: { message: Msg; defaultTo: string }) {
  const router = useRouter();
  const [to, setTo] = useState(message.to_email ?? defaultTo);
  const [subject, setSubject] = useState(message.subject);
  const [body, setBody] = useState(message.body);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const sent = message.status === "sent";

  const send = async () => {
    if (!to) return setNote("Add an email address first.");
    if (!confirm(`Send this email to ${to}?`)) return;
    setBusy(true);
    const r = await fetch(`/api/messages/${message.id}/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, subject, body }) });
    const j = await r.json();
    setNote(r.ok ? (j.sent ? "Sent." : j.reason) : `Error: ${j.error}`);
    setBusy(false);
    router.refresh();
  };

  return (
    <section className="card grid gap-3">
      <div className="flex items-center justify-between"><h2 className="text-xl font-extrabold">Email</h2><span className="pill">{message.status}</span></div>
      <label className="label">To<input className="input" value={to} onChange={(e) => setTo(e.target.value)} disabled={sent} placeholder="owner@business.com" /></label>
      <label className="label">Subject<input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={sent} /></label>
      <label className="label">Message<textarea className="input min-h-56" value={body} onChange={(e) => setBody(e.target.value)} disabled={sent} /></label>
      <p className="text-xs text-neutral-500">Your signature, a mockup image and an opt-out line with your address are added automatically.</p>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={busy || sent} onClick={send}>{sent ? `Sent ${message.sent_at ? new Date(message.sent_at).toLocaleDateString() : ""}` : "Approve and send"}</button>
        <span className="text-sm">{note}</span>
      </div>
    </section>
  );
}

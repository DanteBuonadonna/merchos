"use client";
import { useState } from "react";
import type { Channel } from "@/lib/core/contact";

type Props = {
  channels: Channel[];
  messages: Partial<Record<Channel["key"], string>>;
  contactedVia: string | null;
  markContacted: (via: string) => Promise<void>;
  compact?: boolean;
};

/**
 * Every way to reach the business. Forms and DMs can't take attachments, so each message
 * carries the proposal link, which shows the mockups. Copy, open, then mark it done.
 */
export default function ContactPanel({ channels, messages, contactedVia, markContacted, compact }: Props) {
  const [active, setActive] = useState<Channel["key"] | undefined>(channels.find((c) => c.key !== "email")?.key ?? channels[0]?.key);
  const [copied, setCopied] = useState(false);
  const [marked, setMarked] = useState(contactedVia);
  const [busy, setBusy] = useState(false);
  const ch = channels.find((c) => c.key === active);
  const msg = active ? messages[active] : undefined;

  if (!channels.length) {
    return <p className="hint">No way to reach them was found online. Walk in, or use &quot;Design anyway&quot; and bring the lookbook.</p>;
  }
  const copy = async () => {
    if (!msg) return;
    await navigator.clipboard.writeText(msg);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const mark = async () => {
    if (!active) return;
    setBusy(true);
    await markContacted(active);
    setMarked(active);
    setBusy(false);
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Ways to reach them">
        {channels.map((c) => (
          <button key={c.key} role="tab" aria-selected={c.key === active} onClick={() => setActive(c.key)}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${c.key === active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2 hover:border-ink-3"}`}>
            {c.label}
          </button>
        ))}
      </div>
      {ch && (
        <div className="grid gap-2">
          <a href={ch.href} target={ch.key === "phone" || ch.key === "email" ? undefined : "_blank"} className="truncate text-sm font-semibold text-cyan-deep underline-offset-2 hover:underline">{ch.value}</a>
          {ch.key === "email" ? (
            <p className="hint">Review and send the email below.</p>
          ) : (
            msg && <pre className={`whitespace-pre-wrap rounded-md bg-steel px-3 py-2.5 font-sans text-[13px] leading-relaxed text-ink ${compact ? "max-h-40 overflow-auto" : ""}`}>{msg}</pre>
          )}
          <div className="flex flex-wrap gap-2">
            {ch.key !== "email" && msg && <button onClick={copy} className="btn-ink btn-sm">{copied ? "Copied" : ch.key === "phone" ? "Copy script" : "Copy message"}</button>}
            {ch.href && ch.key !== "email" && <a href={ch.href} target={ch.key === "phone" ? undefined : "_blank"} className="btn-ghost btn-sm">{ch.key === "phone" ? "Call" : `Open ${ch.label.toLowerCase()}`}</a>}
            <button onClick={mark} disabled={busy || marked === ch.key} className="btn-ghost btn-sm">{marked === ch.key ? "Marked as contacted" : busy ? "Saving" : "Mark as contacted"}</button>
          </div>
        </div>
      )}
      {marked && marked !== active && <p className="text-xs text-ok">Contacted by {channels.find((c) => c.key === marked)?.label.toLowerCase() ?? marked}.</p>}
    </div>
  );
}

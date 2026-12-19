"use client";
import { useEffect, useState } from "react";
import type { Channel } from "@/lib/core/contact";

type Props = {
  prospectId: string;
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
export default function ContactPanel({ prospectId, channels, messages, contactedVia, markContacted, compact }: Props) {
  const [active, setActive] = useState<Channel["key"] | undefined>(channels.find((c) => c.key !== "email")?.key ?? channels[0]?.key);
  const [copied, setCopied] = useState(false);
  const [marked, setMarked] = useState(contactedVia);
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const ch = channels.find((c) => c.key === active);
  const msg = active ? messages[active] : undefined;
  const isDm = ch?.key === "instagram" || ch?.key === "facebook";

  // Fetch the mockup ahead of time: phones only allow sharing right after a tap, with no waiting.
  useEffect(() => {
    if (!isDm || image) return;
    fetch(`/api/prospects/${prospectId}/mockup`).then(async (r) => {
      if (r.ok) setImage(new File([await r.blob()], "merch-concept.png", { type: "image/png" }));
    }).catch(() => {});
  }, [isDm, image, prospectId]);

  const openDm = () => {
    if (!ch?.dm || !msg) return;
    navigator.clipboard.writeText(msg).catch(() => {});
    window.open(ch.dm, "_blank");
    setNote("Message copied. Paste it in the chat.");
  };
  const shareImage = async () => {
    if (!image) return;
    if (navigator.canShare?.({ files: [image] })) {
      try { await navigator.share({ files: [image] }); } catch { /* closed the share sheet */ }
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(image);
      a.download = image.name;
      a.click();
      setNote("Image downloaded. Drag it into the chat.");
    }
  };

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
            {isDm && ch.dm ? (
              <>
                <button onClick={openDm} className="btn-ink btn-sm">Copy message and open DM</button>
                {image && <button onClick={shareImage} className="btn-ghost btn-sm">Send mockup image</button>}
              </>
            ) : ch.key !== "email" && msg && <button onClick={copy} className="btn-ink btn-sm">{copied ? "Copied" : ch.key === "phone" ? "Copy script" : "Copy message"}</button>}
            {ch.href && ch.key !== "email" && !(isDm && ch.dm) && <a href={ch.href} target={ch.key === "phone" ? undefined : "_blank"} className="btn-ghost btn-sm">{ch.key === "phone" ? "Call" : `Open ${ch.label.toLowerCase()}`}</a>}
            <button onClick={mark} disabled={busy || marked === ch.key} className="btn-ghost btn-sm">{marked === ch.key ? "Marked as contacted" : busy ? "Saving" : "Mark as contacted"}</button>
          </div>
        </div>
      )}
      {note && <p className="text-xs text-ink-2" aria-live="polite">{note}</p>}
      {marked && marked !== active && <p className="text-xs text-ok">Contacted by {channels.find((c) => c.key === marked)?.label.toLowerCase() ?? marked}.</p>}
    </div>
  );
}

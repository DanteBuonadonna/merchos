/** Stage names and tones shared by every page, in pipeline order. */
export const STAGES = [
  { key: "found", label: "Found", tone: "idle" },
  { key: "enriched", label: "Site read", tone: "idle" },
  { key: "analyzed", label: "Making artwork", tone: "run" },
  { key: "art_ready", label: "Artwork ready", tone: "run" },
  { key: "designed", label: "Products made", tone: "run" },
  { key: "drafted", label: "Ready to contact", tone: "act" },
  { key: "sent", label: "Contacted", tone: "done" },
  { key: "replied", label: "Replied", tone: "win" },
  { key: "accepted", label: "Signed", tone: "win" },
  { key: "paid", label: "Paid", tone: "win" },
  { key: "skipped", label: "Skipped", tone: "off" },
  { key: "lost", label: "Not interested", tone: "off" },
] as const;

export type Tone = (typeof STAGES)[number]["tone"] | "bad";
export const stageLabel = (k: string) => STAGES.find((s) => s.key === k)?.label ?? k;
export const stageTone = (k: string): Tone => STAGES.find((s) => s.key === k)?.tone ?? "idle";

/** The press-run groups used for the run bar: where every business in a campaign is right now. */
export const RUN_GROUPS = [
  { key: "queued", label: "Queued", stages: ["found", "enriched"], color: "var(--color-ink-3)" },
  { key: "production", label: "In production", stages: ["analyzed", "art_ready", "designed"], color: "var(--color-cyan)" },
  { key: "ready", label: "Ready to contact", stages: ["drafted"], color: "var(--color-warn)" },
  { key: "contacted", label: "Contacted", stages: ["sent"], color: "var(--color-ink)" },
  { key: "won", label: "Replied or signed", stages: ["replied", "accepted", "paid"], color: "var(--color-ok)" },
] as const;

export const TONE_DOT: Record<Tone, string> = {
  idle: "bg-ink-3", run: "bg-cyan", act: "bg-warn", done: "bg-ink", win: "bg-ok", off: "bg-line", bad: "bg-bad",
};

export function town(address?: string | null) {
  const parts = (address ?? "").split(",").map((s) => s.trim());
  return parts.length >= 3 ? `${parts[parts.length - 3]}, ${parts[parts.length - 2].split(" ")[0]}` : address ?? "";
}

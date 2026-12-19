import { stageLabel, stageTone, TONE_DOT } from "@/lib/ui";

export default function StageDot({ stage, error }: { stage: string; error?: string | null }) {
  const tone = error ? "bad" : stageTone(stage);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
      <span className={`size-2 rounded-full ${TONE_DOT[tone]} ${tone === "run" && !error ? "animate-pulse" : ""}`} />
      {error ? "Needs attention" : stageLabel(stage)}
    </span>
  );
}

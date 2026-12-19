import { RUN_GROUPS } from "@/lib/ui";

/**
 * The press-run sheet: every business in a campaign, by where it is in production.
 * One continuous bar split by stage, with the count for each stage under it.
 */
export default function RunBar({ stages, compact = false }: { stages: string[]; compact?: boolean }) {
  const counts = RUN_GROUPS.map((g) => ({ ...g, n: stages.filter((s) => (g.stages as readonly string[]).includes(s)).length }));
  const total = counts.reduce((s, c) => s + c.n, 0);
  if (compact) {
    return (
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-steel-2" role="img" aria-label={counts.map((c) => `${c.label} ${c.n}`).join(", ")}>
        {counts.map((c) => c.n > 0 && <div key={c.key} style={{ width: `${(c.n / total) * 100}%`, background: c.color }} />)}
      </div>
    );
  }
  return (
    <div className="panel p-5">
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-sm bg-steel-2">
        {total === 0 ? null : counts.map((c) => c.n > 0 && <div key={c.key} style={{ flexGrow: c.n, background: c.color }} />)}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-5">
        {counts.map((c) => (
          <div key={c.key} className="grid gap-1">
            <dt className="flex items-center gap-2 text-xs font-medium text-ink-2">
              <span className="size-2 rounded-[2px]" style={{ background: c.color }} />{c.label}
            </dt>
            <dd className="figure text-3xl leading-none">{c.n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

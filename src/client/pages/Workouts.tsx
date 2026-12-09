import { ArrowUpRight, Download } from "lucide-react";
import { useEffect, useState } from "react";
import type { Workout } from "../../shared/types.ts";
import { WorkoutsSkeleton } from "../components/Skeletons.tsx";
import { Button, EmptyNote, InlineError, LoadingBar, PageHeader, cx } from "../components/ui.tsx";
import { loadWorkouts, peekWorkouts } from "../lib/cache.ts";
import { dayOfMonth, fmtDurationSec, fmtKm, fmtNumber, fmtWeekday } from "../lib/format.ts";

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  if (!y || !m) return iso;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function Workouts({ onInspectDate, version }: { onInspectDate: (date: string) => void; version: number }) {
  const [list, setList] = useState<Workout[] | null>(() => peekWorkouts());
  const [filter, setFilter] = useState<string>("ALL");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const cached = peekWorkouts();
    if (cached) {
      setList(cached);
      return;
    }
    setPending(true);
    setError(null);
    loadWorkouts()
      .then((w) => !cancelled && setList(w))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load workouts"))
      .finally(() => !cancelled && setPending(false));
    return () => {
      cancelled = true;
    };
  }, [version, retry]);

  if (!list) {
    if (error)
      return (
        <div className="mx-auto max-w-md space-y-4 py-16">
          <InlineError>{error}</InlineError>
          <Button onClick={() => setRetry((r) => r + 1)}>Try again</Button>
        </div>
      );
    return <WorkoutsSkeleton />;
  }

  const counts = new Map<string, number>();
  for (const w of list) counts.set(w.exerciseType, (counts.get(w.exerciseType) ?? 0) + 1);
  const types = ["ALL", ...[...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))];
  const filtered = filter === "ALL" ? list : list.filter((w) => w.exerciseType === filter);

  const totalSec = filtered.reduce((s, w) => s + (w.durationSec ?? 0), 0);
  const totalM = filtered.reduce((s, w) => s + (w.distanceM ?? 0), 0);
  const totalKcal = filtered.reduce((s, w) => s + (w.caloriesKcal ?? 0), 0);

  // Group by month for an editorial ledger.
  const groups: Array<{ month: string; items: Workout[] }> = [];
  for (const w of filtered) {
    const key = w.date.slice(0, 7);
    const g = groups[groups.length - 1];
    if (g && g.month === key) g.items.push(w);
    else groups.push({ month: key, items: [w] });
  }

  return (
    <div className="space-y-10">
      <PageHeader
        title="Workouts"
        sub={`${list.length} logged sessions`}
        aside={
          <dl className="flex gap-8 font-mono text-[11px] text-faint">
            <div>
              <dt>time</dt>
              <dd className="mt-1 tabular text-[15px] text-paper">{fmtDurationSec(totalSec)}</dd>
            </div>
            <div>
              <dt>distance</dt>
              <dd className="mt-1 tabular text-[15px] text-paper">{totalM ? fmtKm(totalM) : "—"}</dd>
            </div>
            <div>
              <dt>energy</dt>
              <dd className="mt-1 tabular text-[15px] text-paper">{totalKcal ? `${fmtNumber(totalKcal)} kcal` : "—"}</dd>
            </div>
          </dl>
        }
      />

      {list.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Workout type">
          {types.map((t) => {
            const active = filter === t;
            return (
              <button
                key={t}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t)}
                className={cx(
                  "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border px-3 text-[12.5px] font-medium transition-colors duration-150 active:scale-[0.98]",
                  active ? "border-rail bg-rail text-rail-ink" : "border-line bg-ink-1 text-muted hover:border-line-strong hover:text-paper",
                )}
              >
                {t === "ALL" ? "All" : titleCase(t)}
                <span className={cx("font-mono text-[11px] tabular", active ? "text-rail-muted" : "text-faint")}>
                  {t === "ALL" ? list.length : counts.get(t)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <LoadingBar active={pending} />

      {filtered.length === 0 ? (
        <EmptyNote>No workouts recorded yet. They appear here after your wearable syncs an exercise session.</EmptyNote>
      ) : (
        <div className="space-y-12">
          {groups.map((g) => (
            <section key={g.month}>
              <h3 className="mb-3 text-[13px] font-semibold text-muted">{monthLabel(g.month)}</h3>
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-1">
                {g.items.map((w) => (
                  <article key={w.id} className="grid grid-cols-[44px_1fr] gap-x-4 gap-y-4 px-5 py-4.5 md:grid-cols-[60px_minmax(0,1fr)_auto] md:items-center">
                    <div className="leading-none">
                      <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint">{fmtWeekday(w.date)}</div>
                      <div className="mt-1.5 tabular text-[24px] font-light tracking-[-0.03em] text-paper">{dayOfMonth(w.date)}</div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h3 className="text-[15px] font-medium text-paper">{w.displayName ?? titleCase(w.exerciseType)}</h3>
                        <span className="font-mono text-[10.5px] text-faint">
                          {titleCase(w.exerciseType)}
                          {w.deviceName ? ` · ${w.deviceName}` : ""}
                        </span>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-[11.5px] tabular sm:grid-cols-4 md:flex md:gap-8">
                        {(
                          [
                            ["Duration", fmtDurationSec(w.durationSec), null],
                            ["Distance", w.distanceM ? fmtKm(w.distanceM) : "—", null],
                            ["Energy", w.caloriesKcal ? `${fmtNumber(w.caloriesKcal)} kcal` : "—", null],
                            ["Avg / max", w.hrAvg || w.hrMax ? `${fmtNumber(w.hrAvg)} / ${fmtNumber(w.hrMax)} bpm` : "—", "var(--color-hr)"],
                          ] as const
                        ).map(([k, v, c]) => (
                          <div key={k}>
                            <dt className="text-[10px] uppercase tracking-[0.08em] text-faint">{k}</dt>
                            <dd className="mt-1 flex items-center gap-1.5 text-paper">
                              {c && <span className="h-[2px] w-2.5 rounded-full" style={{ background: c }} />}
                              {v}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>

                    <div className="col-span-2 flex items-center gap-2 md:col-span-1 md:justify-end">
                      <Button size="sm" variant="ghost" onClick={() => onInspectDate(w.date)} icon={<ArrowUpRight className="h-3.5 w-3.5" />}>
                        Inspect day
                      </Button>
                      {w.hasGps && (
                        <a
                          href={`/api/workouts/${encodeURIComponent(w.externalId)}/tcx`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-ink-2 hover:text-paper"
                        >
                          <Download className="h-3.5 w-3.5" /> TCX
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

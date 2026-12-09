import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DayDetailResponse } from "../../shared/types.ts";
import { DayTimeline } from "../components/DayTimeline.tsx";
import { DayInspectorSkeleton } from "../components/Skeletons.tsx";
import { SleepHypnogram } from "../components/SleepHypnogram.tsx";
import { Strip, StripCell } from "../components/Strip.tsx";
import { Button, Delta, EmptyNote, Figure, InlineError, LoadingBar, Section, cx } from "../components/ui.tsx";
import { loadDay, peekDay } from "../lib/cache.ts";
import {
  dayOfMonth,
  fmtDayMonth,
  fmtDurationMins,
  fmtDurationSec,
  fmtKm,
  fmtNumber,
  fmtSigned,
  fmtWeekday,
  fmtYear,
} from "../lib/format.ts";
import { withViewTransition } from "../lib/transitions.ts";

function shiftIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function DayInspector({
  selectedDate,
  onSelectDate,
  version,
}: {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  version: number;
}) {
  const [data, setData] = useState<DayDetailResponse | null>(() => peekDay(selectedDate) ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const reqRef = useRef(0);
  const versionRef = useRef(version);

  useEffect(() => {
    const req = ++reqRef.current;
    const versionChanged = versionRef.current !== version;
    versionRef.current = version;

    const apply = (res: DayDetailResponse) => {
      const prev = dataRef.current;
      if (!prev || prev === res) {
        setData(res);
        return;
      }
      if (prev.date === res.date || versionChanged) {
        setData(res);
        return;
      }
      withViewTransition(() => setData(res), { kind: "day", dir: res.date > prev.date ? "forward" : "back" });
    };

    const cached = peekDay(selectedDate);
    if (cached) {
      setPending(false);
      setError(null);
      apply(cached);
      return;
    }
    setPending(true);
    setError(null);
    loadDay(selectedDate)
      .then((res) => {
        if (req === reqRef.current) apply(res);
      })
      .catch((err) => {
        if (req === reqRef.current) setError(err instanceof Error ? err.message : "Could not load this day");
      })
      .finally(() => {
        if (req === reqRef.current) setPending(false);
      });
  }, [selectedDate, version]);

  // Keyboard stepping: ← / → when focus isn't in a field.
  const stepRef = useRef<(d: 1 | -1) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.closest("svg[tabindex]"))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") stepRef.current(-1);
      if (e.key === "ArrowRight") stepRef.current(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pillsRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = pillsRef.current?.querySelector<HTMLElement>("[data-active='true']");
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedDate, data?.date]);

  if (!data) {
    if (error) {
      return (
        <div className="mx-auto max-w-md space-y-4 py-16">
          <InlineError>{error}</InlineError>
          <Button onClick={() => onSelectDate(selectedDate)}>Try again</Button>
        </div>
      );
    }
    return <DayInspectorSkeleton />;
  }

  const settled = data.date === selectedDate || selectedDate === "latest";
  const step = (dir: 1 | -1) => {
    const base = settled ? (dir === 1 ? data.nextDate : data.prevDate) : shiftIso(selectedDate, dir);
    if (base && base !== selectedDate) onSelectDate(base);
  };
  stepRef.current = step;

  const m = data.metric;
  const pills = [...data.availableDates.slice(0, 14)].sort();
  // Title follows loaded data (so it morphs with the body); pills follow intent for instant feedback.
  const shownDate = data.date;
  const intentDate = selectedDate === "latest" ? data.date : selectedDate;
  const tempDelta = m?.skinTempC != null && m?.skinTempBaselineC != null ? m.skinTempC - m.skinTempBaselineC : null;

  return (
    <div className="space-y-10">
      {/* Masthead */}
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="eyebrow">What happened · Day inspector</div>
          <h1 className="mt-3 flex items-baseline gap-3 font-serif text-[40px] leading-[0.95] tracking-[-0.01em] text-paper sm:text-[52px]">
            <span style={{ viewTransitionName: "hero-date" }}>
              {fmtWeekday(shownDate, "long")}, <span className="italic text-muted">{fmtDayMonth(shownDate)}</span>
            </span>
            <span className="font-mono text-[12px] tracking-normal text-faint">{fmtYear(shownDate)}</span>
          </h1>
        </div>

        <div className="flex items-center gap-1 self-start rounded-full border border-line p-[3px] md:self-auto">
          <button
            onClick={() => step(-1)}
            aria-label="Previous day"
            title="Previous day (←)"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.05] hover:text-paper active:scale-90"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <label className="relative">
            <span className="sr-only">Pick a date</span>
            <input
              type="date"
              value={shownDate}
              onChange={(e) => e.target.value && onSelectDate(e.target.value)}
              className="h-9 rounded-full bg-transparent px-3 font-mono text-[12px] tabular text-paper outline-none hover:bg-white/[0.03] focus-visible:bg-white/[0.05]"
            />
          </label>
          <button
            onClick={() => step(1)}
            aria-label="Next day"
            title="Next day (→)"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.05] hover:text-paper active:scale-90"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Recent days */}
      {pills.length > 0 && (
        <div ref={pillsRef} className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {pills.map((d) => {
            const active = d === intentDate;
            return (
              <button
                key={d}
                data-active={active}
                onClick={() => onSelectDate(d)}
                aria-pressed={active}
                className={cx(
                  "relative flex h-14 w-11 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border transition-colors duration-150 active:scale-95",
                  active ? "border-line-strong bg-ink-2 text-paper" : "border-transparent text-faint hover:bg-white/[0.025] hover:text-paper",
                )}
              >
                <span className="font-mono text-[9.5px] uppercase tracking-[0.08em]">{fmtWeekday(d).slice(0, 2)}</span>
                <span className="tabular text-[15px] leading-none">{dayOfMonth(d)}</span>
                {active && <span className="absolute bottom-1.5 h-[3px] w-[3px] rounded-full bg-signal" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="-mt-6">
        <LoadingBar active={pending} />
        {error && (
          <div className="mt-3">
            <InlineError>{error}</InlineError>
          </div>
        )}
      </div>

      <div className="stale space-y-14" data-stale={pending} style={{ viewTransitionName: "day-body" }}>
        <Strip>
          <StripCell label="Steps" swatch="var(--color-steps)" foot={<Delta value={m?.steps} baseline={data.baselines.steps30d} digits={0} />}>
            <Figure value={fmtNumber(m?.steps)} unit={m?.distanceM ? fmtKm(m.distanceM) : undefined} />
          </StripCell>
          <StripCell
            label="Resting HR"
            swatch="var(--color-hr)"
            foot={<Delta value={m?.restingHr} baseline={data.baselines.restingHr30d} invertGood />}
          >
            <Figure value={fmtNumber(m?.restingHr)} unit="bpm" />
          </StripCell>
          <StripCell label="HRV" swatch="var(--color-hrv)" foot={<Delta value={m?.hrvMs} baseline={data.baselines.hrv30d} unit="ms" />}>
            <Figure value={fmtNumber(m?.hrvMs, 1)} unit="ms" />
          </StripCell>
          <StripCell
            label="Energy"
            swatch="var(--color-energy)"
            foot={
              <>
                fb {m?.fatBurnMin ?? 0}m · cardio {m?.cardioMin ?? 0}m · peak {m?.peakMin ?? 0}m
              </>
            }
          >
            <Figure value={fmtNumber(m?.totalKcal)} unit="kcal" />
          </StripCell>
        </Strip>

        <Section
          title="24 hours"
          meta={
            m?.hrAvg != null ? `avg ${fmtNumber(m.hrAvg)} bpm · ${fmtNumber(m.hrMin)}–${fmtNumber(m.hrMax)}` : "intraday · 15-min buckets"
          }
        >
          <div className="panel p-4 sm:p-6">
            <DayTimeline buckets={data.intraday} workouts={data.workouts} />
          </div>
        </Section>

        <Section
          title="Sleep architecture"
          meta={data.sleepSessions.length > 1 ? `${data.sleepSessions.length} sessions` : "night ending this day"}
          action={m?.sleepMinutes != null ? <Delta value={m.sleepMinutes} baseline={data.baselines.sleep30d} unit="m" digits={0} /> : undefined}
        >
          {data.sleepSessions.length > 0 ? (
            <div className="space-y-6">
              {data.sleepSessions.map((s, i) => (
                <div key={s.id} className="panel p-4 sm:p-6">
                  <SleepHypnogram session={s} vtHero={i === 0} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyNote>
              {m?.sleepMinutes ? `Summary only: ${fmtDurationMins(m.sleepMinutes)} asleep.` : "No sleep recorded for this wake date."}
            </EmptyNote>
          )}
        </Section>

        <div className="grid gap-x-12 gap-y-14 lg:grid-cols-2">
          <Section title="Nightly biometrics">
            <dl className="divide-y divide-line">
              {(
                [
                  ["Deep-sleep RMSSD", fmtNumber(m?.hrvDeepRmssd, 1), "ms", <Delta key="d" value={m?.hrvMs} baseline={data.baselines.hrv30d} unit="ms" suffix="hrv vs 30d" />],
                  ["Non-REM heart rate", fmtNumber(m?.hrvNonRemHr), "bpm", null],
                  [
                    "SpO₂",
                    m?.spo2Avg != null ? m.spo2Avg.toFixed(1) : "—",
                    m?.spo2Avg != null ? `% · ${m.spo2Min ?? "—"}–${m.spo2Max ?? "—"}` : "%",
                    <Delta key="s" value={m?.spo2Avg} baseline={data.baselines.spo230d} unit="%" />,
                  ],
                  [
                    "Respiration",
                    fmtNumber(m?.respRate, 1),
                    "br/min",
                    <Delta key="r" value={m?.respRate} baseline={data.baselines.respRate30d} invertGood />,
                  ],
                  [
                    "Skin temperature",
                    m?.skinTempC != null ? m.skinTempC.toFixed(2) : "—",
                    tempDelta !== null ? `°C · ${fmtSigned(tempDelta, 2)} vs base` : "°C",
                    null,
                  ],
                ] as const
              ).map(([k, v, u, extra]) => (
                <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 first:pt-0">
                  <dt className="text-[12.5px] text-muted">{k}</dt>
                  <dd className="flex items-baseline gap-3">
                    {extra && <span className="hidden sm:inline">{extra}</span>}
                    <span className="tabular text-[17px] font-light tracking-[-0.02em] text-paper">{v}</span>
                    <span className="font-mono text-[10.5px] text-faint">{u}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section title="Workouts" meta={`${data.workouts.length} this day`}>
            {data.workouts.length === 0 ? (
              <EmptyNote>No workouts logged.</EmptyNote>
            ) : (
              <div className="divide-y divide-line">
                {data.workouts.map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-4 py-3 first:pt-0">
                    <div className="min-w-0">
                      <div className="truncate text-[14px] text-paper">{w.displayName ?? w.exerciseType}</div>
                      <div className="mt-0.5 font-mono text-[11px] tabular text-faint">
                        {fmtDurationSec(w.durationSec)}
                        {w.distanceM ? ` · ${fmtKm(w.distanceM)}` : ""}
                        {w.caloriesKcal ? ` · ${fmtNumber(w.caloriesKcal)} kcal` : ""}
                      </div>
                    </div>
                    {w.hrAvg ? (
                      <div className="text-right font-mono text-[11px] tabular">
                        <div className="text-paper">
                          <span className="mr-1.5 inline-block h-[2px] w-2.5 translate-y-[-3px] rounded-full bg-hr" />
                          {fmtNumber(w.hrAvg)} bpm
                        </div>
                        {w.hrMax ? <div className="text-faint">max {w.hrMax}</div> : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

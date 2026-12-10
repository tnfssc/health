import { ArrowUpRight, ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BodyMeasurement, DailyMetric } from "../../shared/types.ts";
import { TrendsSkeleton } from "../components/Skeletons.tsx";
import { Sparkline } from "../components/Sparkline.tsx";
import { Strip, StripCell } from "../components/Strip.tsx";
import { TrendChart } from "../components/TrendChart.tsx";
import { Button, Figure, InlineError, LoadingBar, PageHeader, Section, Segmented, cx } from "../components/ui.tsx";
import { loadTrends, peekTrends } from "../lib/cache.ts";
import { fmtDurationMins, fmtNumber, fmtShortDate, fmtWeekday } from "../lib/format.ts";

type MetricDef = {
  key: string;
  label: string;
  color: string;
  unit: string;
  pick: (d: DailyMetric) => number | null;
  format: (v: number) => string;
};

const METRICS: MetricDef[] = [
  { key: "steps", label: "Steps", color: "var(--color-steps)", unit: "", pick: (d) => d.steps, format: (v) => fmtNumber(v) },
  { key: "sleep", label: "Sleep", color: "var(--color-sleep)", unit: "", pick: (d) => d.sleepMinutes, format: (v) => fmtDurationMins(v) },
  { key: "rhr", label: "Resting HR", color: "var(--color-hr)", unit: "bpm", pick: (d) => d.restingHr, format: (v) => `${Math.round(v)}` },
  { key: "hrv", label: "HRV", color: "var(--color-hrv)", unit: "ms", pick: (d) => d.hrvMs, format: (v) => v.toFixed(1) },
  { key: "spo2", label: "SpO₂", color: "var(--color-spo2)", unit: "%", pick: (d) => d.spo2Avg, format: (v) => v.toFixed(1) },
  { key: "calories", label: "Calories", color: "var(--color-energy)", unit: "kcal", pick: (d) => d.totalKcal, format: (v) => fmtNumber(v) },
  {
    key: "azm",
    label: "Active zone",
    color: "var(--color-zones)",
    unit: "min",
    pick: (d) => (d.fatBurnMin !== null || d.cardioMin !== null ? (d.fatBurnMin ?? 0) + (d.cardioMin ?? 0) + (d.peakMin ?? 0) : null),
    format: (v) => `${Math.round(v)}`,
  },
  { key: "resp", label: "Respiration", color: "var(--color-resp)", unit: "br/min", pick: (d) => d.respRate, format: (v) => v.toFixed(1) },
  { key: "temp", label: "Skin temp", color: "var(--color-temp)", unit: "°C", pick: (d) => d.skinTempC, format: (v) => v.toFixed(2) },
];

const RANGES = [7, 14, 30, 90] as const;

// Remember the last range across visits (and let App prefetch it before transitioning in).
let lastRange = 30;
export const rememberedRange = () => lastRange;

type Payload = { days: DailyMetric[]; body: BodyMeasurement[] };

export function Trends({ onInspectDate, version }: { onInspectDate: (date: string) => void; version: number }) {
  const [range, setRange] = useState<number>(lastRange);
  const [primaryKey, setPrimaryKey] = useState<string>("steps");
  const [overlayKey, setOverlayKey] = useState<string>("none");
  const [payload, setPayload] = useState<Payload | null>(() => peekTrends(lastRange) ?? null);
  const [shownRange, setShownRange] = useState(lastRange);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const req = useRef(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    lastRange = range;
    const id = ++req.current;
    const cached = peekTrends(range);
    if (cached) {
      setPayload(cached);
      setShownRange(range);
      setPending(false);
      return;
    }
    setPending(true);
    setError(null);
    loadTrends(range)
      .then((res) => {
        if (id !== req.current) return;
        setPayload(res);
        setShownRange(range);
        setHover(null);
      })
      .catch((err) => id === req.current && setError(err instanceof Error ? err.message : "Could not load trends"))
      .finally(() => id === req.current && setPending(false));
  }, [range, version, retry]);

  if (!payload) {
    if (error) {
      return (
        <div className="mx-auto max-w-md space-y-4 py-16">
          <InlineError>{error}</InlineError>
          <Button onClick={() => setRetry((r) => r + 1)}>Try again</Button>
        </div>
      );
    }
    return <TrendsSkeleton />;
  }

  const primary = METRICS.find((m) => m.key === primaryKey) ?? METRICS[0]!;
  const overlay = overlayKey === "none" ? null : (METRICS.find((m) => m.key === overlayKey) ?? null);
  const days = payload.days;

  const primaryPts = days.map((d) => ({ date: d.date, v: primary.pick(d) }));
  const overlayPts = overlay ? days.map((d) => ({ date: d.date, v: overlay.pick(d) })) : [];

  const valid = primaryPts.map((p, i) => ({ ...p, i })).filter((p): p is { date: string; v: number; i: number } => p.v !== null);
  const avg = valid.length ? valid.reduce((s, p) => s + p.v, 0) / valid.length : null;
  const maxPt = valid.length ? valid.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const minPt = valid.length ? valid.reduce((a, b) => (b.v < a.v ? b : a)) : null;

  const hp = hover !== null ? primaryPts[hover] : undefined;
  const ho = hover !== null && overlay ? overlayPts[hover] : undefined;
  const weights = payload.body.filter((b) => b.kind === "weight").sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));

  return (
    <div className="space-y-10">
      <PageHeader
        title="Trends"
        sub={`${shownRange}-day biometric trends & metric overlays`}
        aside={
          <Segmented
            ariaLabel="Range"
            value={range}
            onChange={(v) => setRange(v)}
            options={RANGES.map((r) => ({ value: r, label: <span className="font-mono tabular">{r}d</span> }))}
          />
        }
      />

      {/* Metric selector */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Metric">
        {METRICS.map((m) => {
          const active = primaryKey === m.key;
          return (
            <button
              key={m.key}
              role="tab"
              aria-selected={active}
              onClick={() => {
                setPrimaryKey(m.key);
                if (overlayKey === m.key) setOverlayKey("none");
              }}
              className={cx(
                "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border px-3 text-[12px] font-medium transition-colors duration-150 active:scale-[0.97]",
                active ? "border-paper/40 bg-ink-2 text-paper" : "border-line bg-ink-1 text-muted hover:border-line-strong hover:text-paper",
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
              {m.label}
            </button>
          );
        })}
      </div>

      <div>
        <LoadingBar active={pending} />
        {error && (
          <div className="mt-3">
            <InlineError>{error}</InlineError>
          </div>
        )}
      </div>

      <div className="stale space-y-10" data-stale={pending}>
        <Strip cols={3}>
          <StripCell label={`${shownRange}d average`}>
            <Figure value={avg !== null ? primary.format(avg) : "—"} unit={primary.unit || undefined} size="md" />
          </StripCell>
          <StripCell
            label={<>Peak · {maxPt ? fmtShortDate(maxPt.date) : "—"}</>}
            onClick={maxPt ? () => onInspectDate(maxPt.date) : undefined}
            title="Inspect this day"
          >
            <Figure value={maxPt ? primary.format(maxPt.v) : "—"} unit={primary.unit || undefined} size="md" />
          </StripCell>
          <StripCell
            label={<>Low · {minPt ? fmtShortDate(minPt.date) : "—"}</>}
            onClick={minPt ? () => onInspectDate(minPt.date) : undefined}
            title="Inspect this day"
          >
            <Figure value={minPt ? primary.format(minPt.v) : "—"} unit={primary.unit || undefined} size="md" />
          </StripCell>
        </Strip>

        <div className="panel p-4 sm:p-6">
          {/* Readout */}
          <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] tabular" aria-live="polite">
              {hp ? (
                <>
                  <span className="text-paper">
                    {fmtWeekday(hp.date)} {fmtShortDate(hp.date)}
                  </span>
                  <span className="flex items-center gap-1.5 text-muted">
                    <span className="h-[2px] w-3 rounded-full" style={{ background: primary.color }} />
                    {primary.label} <span className="text-paper">{hp.v !== null ? primary.format(hp.v) : "—"}</span> {primary.unit}
                  </span>
                  {overlay && ho && (
                    <span className="flex items-center gap-1.5 text-muted">
                      <span className="h-[2px] w-3 rounded-full" style={{ background: overlay.color }} />
                      {overlay.label} <span className="text-paper">{ho.v !== null ? overlay.format(ho.v) : "—"}</span> {overlay.unit}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-faint">Scrub to read a day · double-click to inspect</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {hp && (
                <Button size="sm" variant="ghost" onClick={() => onInspectDate(hp.date)} icon={<ArrowUpRight className="h-3.5 w-3.5" />}>
                  Inspect
                </Button>
              )}
              <div className="inline-flex items-center gap-2">
                <label htmlFor="trends-compare" className="text-[12px] text-muted">
                  Compare
                </label>
                <div className="relative inline-flex items-center">
                  <select
                    id="trends-compare"
                    value={overlayKey}
                    onChange={(e) => setOverlayKey(e.target.value)}
                    className="h-8 appearance-none rounded-lg border border-line-strong bg-ink-2 pl-3 pr-8 text-[12px] font-medium text-paper outline-none transition-colors hover:border-paper/35 focus-visible:border-signal"
                  >
                    <option value="none" className="bg-[#0b0b0d] text-white">
                      None
                    </option>
                    {METRICS.filter((m) => m.key !== primaryKey).map((m) => (
                      <option key={m.key} value={m.key} className="bg-[#0b0b0d] text-white">
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted" />
                </div>
              </div>
            </div>
          </div>

          <TrendChart
            label={primary.label}
            points={primaryPts}
            color={primary.color}
            height={overlay ? 220 : 280}
            hover={hover}
            onHover={setHover}
            onPick={onInspectDate}
            avg={avg}
            showAxisDates={!overlay}
            markExtremes={{ maxIdx: maxPt?.i ?? null, minIdx: minPt?.i ?? null }}
          />

          {overlay && (
            <div className="rise-in mt-2 border-t border-line pt-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="label-sm flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: overlay.color }} />
                  {overlay.label} {overlay.unit && <span className="normal-case tracking-normal">· {overlay.unit}</span>}
                </span>
                <button
                  onClick={() => setOverlayKey("none")}
                  aria-label="Remove comparison"
                  className="rounded-full p-1 text-faint transition-colors hover:text-paper"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <TrendChart
                label={overlay.label}
                points={overlayPts}
                color={overlay.color}
                height={150}
                hover={hover}
                onHover={setHover}
                onPick={onInspectDate}
              />
            </div>
          )}
        </div>

        {weights.length > 0 && (
          <Section title="Body measurements" meta={`${weights.length} weigh-ins`}>
            <div className="grid gap-8 md:grid-cols-[220px_1fr]">
              <div>
                <Figure value={weights[0]!.value} unit={weights[0]!.unit} />
                <div className="mt-3">
                  <Sparkline values={[...weights].reverse().map((w) => w.value)} color="var(--color-paper)" width={200} height={36} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-8 sm:grid-cols-4">
                {weights.slice(0, 8).map((w) => (
                  <div key={w.id} className="flex items-baseline justify-between border-b border-line py-2.5">
                    <span className="font-mono text-[11px] text-faint">{fmtShortDate(w.date)}</span>
                    <span className="tabular text-[14px] text-paper">
                      {w.value} <span className="font-mono text-[10px] text-faint">{w.unit}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

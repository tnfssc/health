import { useMemo, useState } from "react";
import type { IntradayBucket, Workout } from "../../shared/types.ts";
import { fmtMinuteOfDay, fmtNumber } from "../lib/format.ts";
import { useElementWidth } from "../lib/hooks.ts";

const GUTTER_L = 34;
const GUTTER_R = 8;
const WORKOUT_H = 20;
const HR_H = 168;
const GAP = 14;
const STEPS_H = 46;
const AXIS_H = 24;

type Band = { id: string; name: string; sMin: number; eMin: number };

function localOffsetMin(first: IntradayBucket): number {
  const d = new Date(first.bucketTime);
  let off = first.minuteOfDay - (d.getUTCHours() * 60 + d.getUTCMinutes());
  if (off < -720) off += 1440;
  if (off > 720) off -= 1440;
  return off;
}

function niceStep(span: number, target: number): number {
  const raw = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n >= 5 ? 10 : n >= 2 ? 5 : n >= 1 ? 2 : 1) * mag;
}

export function DayTimeline({ buckets, workouts }: { buckets: IntradayBucket[]; workouts: Workout[] }) {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null); // bucket index

  const sorted = useMemo(() => [...buckets].sort((a, b) => a.minuteOfDay - b.minuteOfDay), [buckets]);

  const bands: Band[] = useMemo(() => {
    const first = sorted[0];
    if (!first) return [];
    const off = localOffsetMin(first);
    return workouts.map((w) => {
      const s = new Date(Date.parse(w.startTime) + off * 60_000);
      const e = new Date(Date.parse(w.endTime) + off * 60_000);
      const sMin = s.getUTCHours() * 60 + s.getUTCMinutes();
      let eMin = e.getUTCHours() * 60 + e.getUTCMinutes();
      if (eMin < sMin) eMin = 1440;
      return { id: w.id, name: w.displayName ?? w.exerciseType, sMin, eMin: Math.max(sMin + 15, eMin) };
    });
  }, [sorted, workouts]);

  if (sorted.length === 0) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 text-center">
        <div className="text-[13px] text-paper">No intraday curve for this day</div>
        <div className="mt-1.5 max-w-sm text-[12px] leading-relaxed text-faint">
          15-minute heart rate and steps are kept for the most recent 7–14 days. Sync now to pull fresh intraday activity.
        </div>
      </div>
    );
  }

  const plotW = Math.max(60, width - GUTTER_L - GUTTER_R);
  const x = (min: number) => GUTTER_L + (min / 1440) * plotW;
  const hrTop = WORKOUT_H + 8;
  const stepsTop = hrTop + HR_H + GAP;
  const axisTop = stepsTop + STEPS_H;
  const svgH = axisTop + AXIS_H;

  const hrVals = sorted.flatMap((b) => [b.hrMin ?? b.hrAvg, b.hrMax ?? b.hrAvg]).filter((v): v is number => v !== null);
  const lo = hrVals.length ? Math.min(...hrVals) : 50;
  const hi = hrVals.length ? Math.max(...hrVals) : 120;
  const step = niceStep(hi - lo || 20, 3);
  const yMin = Math.floor((lo - 4) / step) * step;
  const yMax = Math.ceil((hi + 4) / step) * step;
  const y = (v: number) => hrTop + (1 - (v - yMin) / (yMax - yMin || 1)) * HR_H;
  const yTicks: number[] = [];
  for (let t = yMin; t <= yMax + 0.001; t += step) yTicks.push(t);

  const maxSteps = Math.max(1, ...sorted.map((b) => b.steps ?? 0));
  const barW = Math.max(1, (15 / 1440) * plotW - 1.5);

  // Break line at gaps > 30 min or nulls.
  const segments: Array<Array<IntradayBucket>> = [];
  let cur: IntradayBucket[] = [];
  sorted.forEach((b, i) => {
    const prev = sorted[i - 1];
    if (b.hrAvg === null || (prev && b.minuteOfDay - prev.minuteOfDay > 30)) {
      if (cur.length) segments.push(cur);
      cur = [];
    }
    if (b.hrAvg !== null) cur.push(b);
  });
  if (cur.length) segments.push(cur);

  const linePath = (seg: IntradayBucket[]) =>
    seg.map((b, i) => `${i ? "L" : "M"}${x(b.minuteOfDay + 7.5).toFixed(1)},${y(b.hrAvg!).toFixed(1)}`).join("");
  const rangePath = (seg: IntradayBucket[]) => {
    const top = seg.map((b, i) => `${i ? "L" : "M"}${x(b.minuteOfDay + 7.5).toFixed(1)},${y(b.hrMax ?? b.hrAvg!).toFixed(1)}`).join("");
    const bot = [...seg].reverse().map((b) => `L${x(b.minuteOfDay + 7.5).toFixed(1)},${y(b.hrMin ?? b.hrAvg!).toFixed(1)}`).join("");
    return `${top}${bot}Z`;
  };

  const xTickEvery = plotW < 420 ? 360 : 180;
  const xTicks: number[] = [];
  for (let m = 0; m <= 1440; m += xTickEvery) xTicks.push(m);

  const peak = sorted.reduce<IntradayBucket | null>((a, b) => ((b.hrMax ?? b.hrAvg ?? -1) > (a?.hrMax ?? a?.hrAvg ?? -1) ? b : a), null);
  const stepTotal = sorted.reduce((s, b) => s + (b.steps ?? 0), 0);

  const hb = hover !== null ? sorted[hover] : null;
  const hbBand = hb ? bands.find((w) => hb.minuteOfDay + 7.5 >= w.sMin && hb.minuteOfDay < w.eMin) : null;

  const onMove = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const min = ((clientX - r.left - GUTTER_L) / plotW) * 1440;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < sorted.length; i++) {
      const d = Math.abs(sorted[i]!.minuteOfDay + 7.5 - min);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    setHover(bestD <= 30 ? best : null);
  };

  return (
    <div className="space-y-4">
      {/* Readout */}
      <div className="flex min-h-7 flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11px] tabular" aria-live="polite">
        {hb ? (
          <>
            <span className="text-paper">
              {fmtMinuteOfDay(hb.minuteOfDay)}–{fmtMinuteOfDay(Math.min(1439, hb.minuteOfDay + 15))}
            </span>
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-[2px] w-3 rounded-full bg-hr" />
              <span className="text-paper">{hb.hrAvg !== null ? Math.round(hb.hrAvg) : "—"}</span> bpm
              {hb.hrMin !== null && hb.hrMax !== null && (
                <span className="text-faint">
                  ({hb.hrMin}–{hb.hrMax})
                </span>
              )}
            </span>
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-[2px] bg-paper/40" />
              <span className="text-paper">{fmtNumber(hb.steps ?? 0)}</span> steps
            </span>
            {hbBand && (
              <span className="flex items-center gap-1.5 text-signal">
                <span className="hatch h-2.5 w-3 rounded-[2px] border border-signal/50" />
                {hbBand.name}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="text-faint">Scrub the day</span>
            {peak && (
              <span className="text-muted">
                Peak <span className="text-paper">{peak.hrMax ?? Math.round(peak.hrAvg ?? 0)}</span> bpm at{" "}
                <span className="text-paper">{fmtMinuteOfDay(peak.minuteOfDay)}</span>
              </span>
            )}
            <span className="text-muted">
              <span className="text-paper">{fmtNumber(stepTotal)}</span> steps logged
            </span>
          </>
        )}
      </div>

      <div ref={wrapRef} className="w-full select-none">
        <svg
          width={width}
          height={svgH}
          viewBox={`0 0 ${width} ${svgH}`}
          className="block h-auto w-full max-w-full touch-pan-y"
          role="img"
          aria-label="24-hour heart rate, steps and workouts"
          onPointerMove={(e) => onMove(e.clientX, e.currentTarget)}
          onPointerDown={(e) => onMove(e.clientX, e.currentTarget)}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHover(null);
          }}
        >
          <defs>
            <pattern id="wk-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-signal)" strokeOpacity="0.35" strokeWidth="1" />
            </pattern>
            <linearGradient id="hr-range" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-hr)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--color-hr)" stopOpacity="0.08" />
            </linearGradient>
          </defs>

          {/* Night shading 00–06 */}
          <rect x={x(0)} y={hrTop} width={x(360) - x(0)} height={axisTop - hrTop} fill="var(--color-ink-2)" opacity={0.55} />

          {/* Workout windows: hatched lane on top + faint column through the plot */}
          {bands.map((b) => {
            const bx = x(b.sMin);
            const bw = Math.max(3, x(b.eMin) - bx);
            return (
              <g key={b.id}>
                <rect x={bx} y={hrTop} width={bw} height={axisTop - hrTop} fill="var(--color-signal)" opacity={0.045} />
                <rect x={bx} y={2} width={bw} height={WORKOUT_H - 4} rx={3} fill="url(#wk-hatch)" stroke="var(--color-signal)" strokeOpacity={0.55} />
                {bw > 54 && (
                  <text x={bx + 6} y={WORKOUT_H / 2 + 0.5} dominantBaseline="central" fontSize={10} fill="var(--color-paper)" className="font-sans">
                    {b.name.length > bw / 6 ? `${b.name.slice(0, Math.floor(bw / 6.2))}…` : b.name}
                  </text>
                )}
              </g>
            );
          })}

          {/* HR grid */}
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={GUTTER_L} x2={GUTTER_L + plotW} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
              <text x={GUTTER_L - 8} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize={10} className="font-mono" fill="var(--color-faint)">
                {t}
              </text>
            </g>
          ))}

          {/* HR range + avg */}
          {segments.map((seg, i) => (
            <g key={i}>
              {seg.length > 1 && <path d={rangePath(seg)} fill="url(#hr-range)" />}
              <path d={linePath(seg)} fill="none" stroke="var(--color-hr)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}

          {/* Steps lane */}
          <line x1={GUTTER_L} x2={GUTTER_L + plotW} y1={axisTop} y2={axisTop} stroke="var(--color-line-strong)" />
          <text x={GUTTER_L - 8} y={stepsTop + 6} textAnchor="end" fontSize={9} className="font-mono" letterSpacing="0.06em" fill="var(--color-faint)">
            STEP
          </text>
          {sorted.map((b, i) => {
            const v = b.steps ?? 0;
            if (v <= 0) return null;
            const h = Math.max(1.5, Math.sqrt(v / maxSteps) * (STEPS_H - 4));
            return (
              <rect
                key={b.minuteOfDay}
                x={x(b.minuteOfDay) + 0.75}
                y={axisTop - h}
                width={barW}
                height={h}
                rx={Math.min(1.5, barW / 2)}
                fill="var(--color-steps)"
                opacity={hover === i ? 0.95 : hover !== null ? 0.3 : 0.6}
              />
            );
          })}

          {/* X axis */}
          {xTicks.map((m) => (
            <text
              key={m}
              x={x(m)}
              y={axisTop + 16}
              textAnchor={m === 0 ? "start" : m === 1440 ? "end" : "middle"}
              fontSize={10}
              className="font-mono"
              fill="var(--color-faint)"
            >
              {String(Math.floor(m / 60) % 24 === 0 && m === 1440 ? 24 : Math.floor(m / 60)).padStart(2, "0")}
            </text>
          ))}

          {/* Cursor */}
          {hb && (
            <g pointerEvents="none">
              <line
                x1={x(hb.minuteOfDay + 7.5)}
                x2={x(hb.minuteOfDay + 7.5)}
                y1={hrTop - 2}
                y2={axisTop}
                stroke="var(--color-paper)"
                strokeOpacity={0.7}
                strokeWidth={1}
              />
              {hb.hrAvg !== null && (
                <>
                  <circle cx={x(hb.minuteOfDay + 7.5)} cy={y(hb.hrAvg)} r={6} fill="var(--color-ink-1)" />
                  <circle cx={x(hb.minuteOfDay + 7.5)} cy={y(hb.hrAvg)} r={3.5} fill="var(--color-hr)" />
                </>
              )}
            </g>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10.5px] text-faint">
        <span className="flex items-center gap-1.5">
          <span className="h-[2px] w-3.5 rounded-full bg-hr" /> Heart rate · avg
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3.5 rounded-[2px] bg-hr/25" /> min–max
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[2px] bg-paper/40" /> Steps / 15 min
        </span>
        {bands.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="hatch h-2.5 w-3.5 rounded-[2px] border border-signal/50" /> Workout
          </span>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import type { SleepSession } from "../../shared/types.ts";
import { fmtClockFromOffset, fmtDurationMins } from "../lib/format.ts";
import { useElementWidth } from "../lib/hooks.ts";
import { cx } from "./ui.tsx";

type StageKey = "AWAKE" | "REM" | "LIGHT" | "DEEP";

export const STAGES: Record<StageKey, { label: string; color: string; row: number }> = {
  AWAKE: { label: "Awake", color: "var(--color-awake)", row: 0 },
  REM: { label: "REM", color: "var(--color-rem)", row: 1 },
  LIGHT: { label: "Light", color: "var(--color-light)", row: 2 },
  DEEP: { label: "Deep", color: "var(--color-deep)", row: 3 },
};
const ORDER: StageKey[] = ["AWAKE", "REM", "LIGHT", "DEEP"];

function normStage(s: string): StageKey {
  const u = s.toUpperCase();
  if (u === "AWAKE" || u === "WAKE" || u === "RESTLESS") return "AWAKE";
  if (u === "REM") return "REM";
  if (u === "DEEP") return "DEEP";
  return "LIGHT";
}

type Seg = { key: StageKey; s: number; e: number };

const GUTTER = 52; // left label column (px)
const LANE_H = 30;
const LANE_GAP = 6;
const TOP = 6;
const AXIS_H = 26;

export function SleepHypnogram({ session, vtHero }: { session: SleepSession; vtHero?: boolean }) {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [cursor, setCursor] = useState<number | null>(null); // ms
  const [focus, setFocus] = useState<StageKey | null>(null);

  const startMs = Date.parse(session.startTime);
  const endMs = Date.parse(session.endTime);
  const total = Math.max(1, endMs - startMs);
  const off = session.utcOffsetSec;
  const clock = (ms: number) => fmtClockFromOffset(new Date(ms).toISOString(), off);

  const segs: Seg[] = useMemo(
    () =>
      session.stages
        .map((st) => ({
          key: normStage(st.stage),
          s: Math.max(startMs, Date.parse(st.startTime)),
          e: Math.min(endMs, Date.parse(st.endTime)),
        }))
        .filter((x) => Number.isFinite(x.s) && Number.isFinite(x.e) && x.e > x.s)
        .sort((a, b) => a.s - b.s),
    [session.stages, startMs, endMs],
  );

  const plotW = Math.max(40, width - GUTTER);
  const plotH = TOP + 4 * LANE_H + 3 * LANE_GAP;
  const svgH = plotH + AXIS_H;
  const xOf = (ms: number) => GUTTER + ((ms - startMs) / total) * plotW;
  const laneY = (row: number) => TOP + row * (LANE_H + LANE_GAP);

  const activeSeg = cursor !== null ? segs.find((g) => cursor >= g.s && cursor < g.e) ?? null : null;
  const highlight: StageKey | null = activeSeg?.key ?? focus;

  // Hour ticks: every hour, thinned on narrow widths.
  const ticks = useMemo(() => {
    const hourMs = 3_600_000;
    const firstLocal = Math.ceil((startMs + off * 1000) / hourMs) * hourMs - off * 1000;
    const out: number[] = [];
    for (let t = firstLocal; t <= endMs; t += hourMs) out.push(t);
    const step = plotW / Math.max(1, out.length) < 46 ? 2 : 1;
    return out.filter((_, i) => i % step === 0);
  }, [startMs, endMs, off, plotW]);

  const eff =
    session.minutesAsleep && session.minutesInBed ? Math.round((session.minutesAsleep / session.minutesInBed) * 100) : null;

  const totals: Record<StageKey, number | null> = {
    DEEP: session.deepMinutes,
    REM: session.remMinutes,
    LIGHT: session.lightMinutes,
    AWAKE: session.awakeMinutes,
  };
  const totalMins = Math.max(1, ORDER.reduce((s, k) => s + (totals[k] ?? 0), 0) || session.minutesInBed || 1);

  const scrubAt = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const px = clientX - r.left - GUTTER;
    const f = Math.min(1, Math.max(0, px / plotW));
    setCursor(startMs + f * total);
  };

  const stepFocus = (dir: 1 | -1) => {
    if (segs.length === 0) return;
    const ref = activeSeg?.s ?? cursor ?? (dir === 1 ? startMs - 1 : endMs + 1);
    let idx = -1;
    if (dir === 1) idx = segs.findIndex((g) => g.s > ref);
    else for (let i = segs.length - 1; i >= 0; i--) if (segs[i]!.s < ref) { idx = i; break; }
    const g = segs[idx === -1 ? (dir === 1 ? segs.length - 1 : 0) : idx]!;
    setCursor(g.s + (g.e - g.s) / 2);
  };

  // Step-line path (classic hypnogram trace) through lane centres.
  const trace = segs
    .map((g, i) => {
      const y = laneY(STAGES[g.key].row) + LANE_H / 2;
      return `${i === 0 ? "M" : "L"}${xOf(g.s).toFixed(1)},${y}H${xOf(g.e).toFixed(1)}`;
    })
    .join("");

  return (
    <div className="space-y-5">
      {/* Masthead */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex items-baseline gap-4">
          <span className="tabular text-[38px] font-light leading-none tracking-[-0.035em] text-paper">
            {fmtDurationMins(session.minutesAsleep)}
          </span>
          <div className="flex flex-col gap-1 font-mono text-[11px] tabular text-muted">
            <span>
              {clock(startMs)} <span className="text-faint">→</span> {clock(endMs)}
            </span>
            <span className="text-faint">
              {eff !== null ? `${eff}% efficient` : "asleep"}
              {session.deviceName ? ` · ${session.deviceName}` : ""}
            </span>
          </div>
        </div>

        {/* Readout — fixed height so scrubbing never shifts layout */}
        <div className="flex h-7 min-w-0 items-center font-mono text-[11px] tabular" aria-live="polite">
          {activeSeg ? (
            <span className="flex items-center gap-2 rounded-full border border-line-strong bg-ink-2 px-3 py-1.5 text-paper">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: STAGES[activeSeg.key].color }} />
              <span className="font-sans text-[12px] font-medium">{STAGES[activeSeg.key].label}</span>
              <span className="text-muted">
                {clock(activeSeg.s)}–{clock(activeSeg.e)}
              </span>
              <span>{Math.max(1, Math.round((activeSeg.e - activeSeg.s) / 60000))}m</span>
            </span>
          ) : (
            <span className="text-faint">{segs.length ? "Scrub the night to inspect each stage" : ""}</span>
          )}
        </div>
      </div>

      {/* Plot */}
      <div ref={wrapRef} className={cx("relative w-full select-none", vtHero && "vt-sleep-hero")} style={vtHero ? { viewTransitionName: "sleep-hero" } : undefined}>
        {segs.length > 0 ? (
          <svg
            width={width}
            height={svgH}
            viewBox={`0 0 ${width} ${svgH}`}
            role="img"
            aria-label={`Sleep hypnogram ${clock(startMs)} to ${clock(endMs)}`}
            tabIndex={0}
            className="block h-auto w-full max-w-full touch-pan-y outline-none"
            onPointerMove={(e) => scrubAt(e.clientX, e.currentTarget)}
            onPointerDown={(e) => scrubAt(e.clientX, e.currentTarget)}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setCursor(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                stepFocus(1);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                stepFocus(-1);
              } else if (e.key === "Escape") setCursor(null);
            }}
            onBlur={() => setCursor(null)}
          >
            {/* Lanes */}
            {ORDER.map((k) => {
              const y = laneY(STAGES[k].row);
              const dim = highlight && highlight !== k;
              return (
                <g key={k}>
                  <rect x={GUTTER} y={y} width={plotW} height={LANE_H} rx={5} fill="var(--color-ink-2)" opacity={0.65} />
                  <text
                    x={0}
                    y={y + LANE_H / 2}
                    dominantBaseline="central"
                    className="font-mono"
                    fontSize={10}
                    letterSpacing="0.08em"
                    fill={dim ? "var(--color-faint)" : "var(--color-muted)"}
                  >
                    {STAGES[k].label.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Hour grid */}
            {ticks.map((t) => (
              <line key={t} x1={xOf(t)} x2={xOf(t)} y1={TOP} y2={plotH} stroke="var(--color-line)" />
            ))}

            {/* Trace */}
            <path d={trace} fill="none" stroke="var(--color-line-strong)" strokeWidth={1.1} strokeLinejoin="round" />

            {/* Stage blocks */}
            {segs.map((g, i) => {
              const st = STAGES[g.key];
              const x = xOf(g.s);
              const w = Math.max(1.5, xOf(g.e) - x - 1);
              const isActive = activeSeg === g;
              const dim = highlight !== null && highlight !== g.key;
              return (
                <rect
                  key={i}
                  x={x}
                  y={laneY(st.row) + 4}
                  width={w}
                  height={LANE_H - 8}
                  rx={Math.min(3, w / 2)}
                  fill={st.color}
                  opacity={dim ? 0.28 : isActive ? 1 : 0.9}
                  stroke={isActive ? "var(--color-paper)" : "none"}
                  strokeWidth={isActive ? 1.25 : 0}
                  style={{ transition: "opacity 160ms ease" }}
                />
              );
            })}

            {/* Time axis */}
            {ticks.map((t) => (
              <text
                key={`l-${t}`}
                x={xOf(t)}
                y={plotH + 17}
                textAnchor="middle"
                fontSize={10}
                className="font-mono"
                fill="var(--color-faint)"
              >
                {clock(t).slice(0, 2)}
              </text>
            ))}

            {/* Cursor */}
            {cursor !== null && (
              <g pointerEvents="none">
                <line x1={xOf(cursor)} x2={xOf(cursor)} y1={TOP - 4} y2={plotH + 3} stroke="var(--color-paper)" strokeWidth={1} />
                <rect x={xOf(cursor) - 22} y={plotH + 5} width={44} height={17} rx={8.5} fill="var(--color-paper)" />
                <text x={xOf(cursor)} y={plotH + 16.5} textAnchor="middle" fontSize={10} className="font-mono" fill="var(--color-ink-0)">
                  {clock(cursor)}
                </text>
              </g>
            )}
          </svg>
        ) : (
          <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-[13px] text-faint">
            This night was recorded as a summary — no minute-level stage intervals.
          </div>
        )}
      </div>

      {/* Composition: one stacked bar + legend that doubles as a stage filter */}
      <div className="space-y-3">
        <div className="flex h-1.5 w-full gap-[2px] overflow-hidden rounded-full">
          {(["DEEP", "LIGHT", "REM", "AWAKE"] as StageKey[]).map((k) => {
            const m = totals[k] ?? 0;
            if (m <= 0) return null;
            return (
              <div
                key={k}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{
                  width: `${(m / totalMins) * 100}%`,
                  background: STAGES[k].color,
                  opacity: highlight && highlight !== k ? 0.3 : 1,
                  transition: "opacity 160ms ease",
                }}
              />
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          {(["DEEP", "LIGHT", "REM", "AWAKE"] as StageKey[]).map((k) => {
            const m = totals[k];
            const pct = m !== null && m !== undefined ? Math.round((m / totalMins) * 100) : null;
            return (
              <button
                key={k}
                type="button"
                onMouseEnter={() => setFocus(k)}
                onMouseLeave={() => setFocus(null)}
                onFocus={() => setFocus(k)}
                onBlur={() => setFocus(null)}
                onClick={() => setFocus((f) => (f === k ? null : k))}
                aria-pressed={focus === k}
                className={cx(
                  "flex items-baseline justify-between gap-2 rounded-md py-1 text-left transition-opacity",
                  highlight && highlight !== k && "opacity-45",
                )}
              >
                <span className="flex items-center gap-2 text-[12px] text-muted">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: STAGES[k].color }} />
                  {STAGES[k].label}
                </span>
                <span className="font-mono text-[12px] tabular text-paper">
                  {fmtDurationMins(m)}
                  <span className="ml-1.5 text-faint">{pct !== null ? `${pct}%` : ""}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

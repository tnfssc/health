import { useState } from "react";
import type { SleepSession, SleepStage } from "../../shared/types.ts";
import { fmtClockFromOffset, fmtDurationMins } from "../lib/format.ts";

const STAGE_STYLE: Record<
  string,
  { label: string; color: string; row: number; badge: string }
> = {
  AWAKE: { label: "Awake", color: "#fb7185", row: 0, badge: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
  REM: { label: "REM", color: "#38bdf8", row: 1, badge: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  LIGHT: { label: "Light", color: "#818cf8", row: 2, badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" },
  DEEP: { label: "Deep", color: "#34d399", row: 3, badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
};

export function SleepHypnogram({ session }: { session: SleepSession }) {
  const [hovered, setHovered] = useState<SleepStage | null>(null);
  const startMs = Date.parse(session.startTime);
  const endMs = Date.parse(session.endTime);
  const totalMs = Math.max(1, endMs - startMs);

  const stages = session.stages;
  const eff =
    session.minutesAsleep && session.minutesInBed
      ? Math.round((session.minutesAsleep / session.minutesInBed) * 100)
      : null;

  const rowHeight = 28;
  const rowGap = 10;
  const topPad = 12;
  const svgHeight = topPad + 4 * rowHeight + 3 * rowGap + 24;

  // Compute 5 evenly spaced time ticks
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    pct: f * 100,
    label: fmtClockFromOffset(new Date(startMs + totalMs * f).toISOString(), session.utcOffsetSec),
  }));

  return (
    <div className="space-y-4">
      {/* Header stats */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="text-2xl font-semibold tabular text-white">
            {fmtDurationMins(session.minutesAsleep)}
          </span>
          <span className="text-xs text-zinc-400 tabular">
            {fmtClockFromOffset(session.startTime, session.utcOffsetSec)} →{" "}
            {fmtClockFromOffset(session.endTime, session.utcOffsetSec)}
          </span>
          {eff !== null && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 tabular">
              {eff}% efficiency
            </span>
          )}
        </div>

        {/* Hovered stage detail pill */}
        <div className="min-h-[26px] flex items-center">
          {hovered ? (
            <div className="text-xs flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10 tabular">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: STAGE_STYLE[hovered.stage]?.color ?? "#a1a1aa" }}
              />
              <span className="font-medium text-white">
                {STAGE_STYLE[hovered.stage]?.label ?? hovered.stage}
              </span>
              <span className="text-zinc-400">
                {fmtClockFromOffset(hovered.startTime, session.utcOffsetSec)} –{" "}
                {fmtClockFromOffset(hovered.endTime, session.utcOffsetSec)}
              </span>
              <span className="text-zinc-300 font-medium">
                ({Math.max(1, Math.round((Date.parse(hovered.endTime) - Date.parse(hovered.startTime)) / 60000))}m)
              </span>
            </div>
          ) : (
            <span className="text-xs text-zinc-500">Hover or tap any block to inspect exact interval</span>
          )}
        </div>
      </div>

      {/* Hypnogram SVG */}
      {stages.length > 0 ? (
        <div className="relative select-none">
          <div className="flex gap-3">
            <div className="flex flex-col justify-between py-3 text-[11px] text-zinc-500 font-medium w-11 shrink-0" style={{ height: svgHeight - 24 }}>
              <span>Awake</span>
              <span>REM</span>
              <span>Light</span>
              <span>Deep</span>
            </div>
            <div className="flex-1 min-w-0">
              <svg viewBox={`0 0 1000 ${svgHeight}`} className="w-full h-auto overflow-visible" preserveAspectRatio="none">
                {/* Horizontal guide bands */}
                {[0, 1, 2, 3].map((row) => (
                  <rect
                    key={row}
                    x={0}
                    y={topPad + row * (rowHeight + rowGap)}
                    width={1000}
                    height={rowHeight}
                    rx={6}
                    fill="rgba(255,255,255,0.025)"
                  />
                ))}

                {/* Connecting transitions */}
                {stages.slice(0, -1).map((st, idx) => {
                  const next = stages[idx + 1]!;
                  const x = ((Date.parse(st.endTime) - startMs) / totalMs) * 1000;
                  const r1 = STAGE_STYLE[st.stage]?.row ?? 2;
                  const r2 = STAGE_STYLE[next.stage]?.row ?? 2;
                  const y1 = topPad + r1 * (rowHeight + rowGap) + rowHeight / 2;
                  const y2 = topPad + r2 * (rowHeight + rowGap) + rowHeight / 2;
                  return (
                    <line
                      key={`t-${idx}`}
                      x1={x}
                      x2={x}
                      y1={y1}
                      y2={y2}
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth={1.2}
                    />
                  );
                })}

                {/* Stage blocks */}
                {stages.map((st, idx) => {
                  const s = Math.max(startMs, Date.parse(st.startTime));
                  const e = Math.min(endMs, Date.parse(st.endTime));
                  const x = ((s - startMs) / totalMs) * 1000;
                  const w = Math.max(3, ((e - s) / totalMs) * 1000);
                  const style = STAGE_STYLE[st.stage] ?? STAGE_STYLE["LIGHT"]!;
                  const y = topPad + style.row * (rowHeight + rowGap);
                  const isActive = hovered === st;
                  return (
                    <rect
                      key={idx}
                      x={x}
                      y={y + 2}
                      width={w}
                      height={rowHeight - 4}
                      rx={4}
                      fill={style.color}
                      fillOpacity={hovered && !isActive ? 0.45 : 0.92}
                      stroke={isActive ? "#ffffff" : "none"}
                      strokeWidth={isActive ? 2 : 0}
                      className="cursor-pointer transition-opacity"
                      onMouseEnter={() => setHovered(st)}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => setHovered(isActive ? null : st)}
                    />
                  );
                })}
              </svg>

              {/* Time axis */}
              <div className="flex justify-between text-[11px] text-zinc-500 tabular mt-1">
                {ticks.map((t, i) => (
                  <span key={i}>{t.label}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-xs text-zinc-500 py-4 text-center bg-white/[0.02] rounded-xl border border-white/[0.05]">
          Summary recorded without minute-level stage intervals.
        </div>
      )}

      {/* Stage summary pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
        {(
          [
            ["DEEP", session.deepMinutes],
            ["REM", session.remMinutes],
            ["LIGHT", session.lightMinutes],
            ["AWAKE", session.awakeMinutes],
          ] as const
        ).map(([key, mins]) => {
          const st = STAGE_STYLE[key]!;
          const total = Math.max(1, session.minutesInBed ?? session.minutesAsleep ?? 1);
          const pct = mins !== null && mins !== undefined ? Math.round((mins / total) * 100) : null;
          return (
            <div key={key} className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: st.color }} />
                  {st.label}
                </span>
                {pct !== null && <span className="tabular text-zinc-500">{pct}%</span>}
              </div>
              <div className="text-sm font-semibold tabular text-zinc-100 mt-0.5">
                {fmtDurationMins(mins)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

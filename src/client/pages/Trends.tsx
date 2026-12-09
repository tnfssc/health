import { useEffect, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BodyMeasurement, DailyMetric } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { fmtDurationMins, fmtNumber, fmtShortDate } from "../lib/format.ts";

type MetricDef = {
  key: string;
  label: string;
  color: string;
  unit: string;
  pick: (d: DailyMetric) => number | null;
  format: (v: number) => string;
};

const METRICS: MetricDef[] = [
  { key: "steps", label: "Steps", color: "#34d399", unit: "", pick: (d) => d.steps, format: (v) => fmtNumber(v) },
  { key: "sleep", label: "Sleep", color: "#818cf8", unit: "min", pick: (d) => d.sleepMinutes, format: (v) => fmtDurationMins(v) },
  { key: "rhr", label: "Resting HR", color: "#fb7185", unit: "bpm", pick: (d) => d.restingHr, format: (v) => `${Math.round(v)} bpm` },
  { key: "hrv", label: "HRV", color: "#38bdf8", unit: "ms", pick: (d) => d.hrvMs, format: (v) => `${v.toFixed(1)} ms` },
  { key: "spo2", label: "SpO2", color: "#2dd4bf", unit: "%", pick: (d) => d.spo2Avg, format: (v) => `${v.toFixed(1)}%` },
  { key: "calories", label: "Calories", color: "#fbbf24", unit: "kcal", pick: (d) => d.totalKcal, format: (v) => `${fmtNumber(v)} kcal` },
  {
    key: "azm",
    label: "Active Zone Min",
    color: "#f97316",
    unit: "m",
    pick: (d) => (d.fatBurnMin !== null || d.cardioMin !== null ? (d.fatBurnMin ?? 0) + (d.cardioMin ?? 0) + (d.peakMin ?? 0) : null),
    format: (v) => `${Math.round(v)} min`,
  },
  { key: "resp", label: "Resp Rate", color: "#22d3ee", unit: "br/m", pick: (d) => d.respRate, format: (v) => `${v.toFixed(1)} br/m` },
  { key: "temp", label: "Skin Temp", color: "#fb923c", unit: "°C", pick: (d) => d.skinTempC, format: (v) => `${v.toFixed(2)}°C` },
];

export function Trends({ onInspectDate }: { onInspectDate: (date: string) => void }) {
  const [range, setRange] = useState<number>(30);
  const [primaryKey, setPrimaryKey] = useState<string>("steps");
  const [overlayKey, setOverlayKey] = useState<string>("none");
  const [days, setDays] = useState<DailyMetric[]>([]);
  const [body, setBody] = useState<BodyMeasurement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .trends(range)
      .then((res) => {
        if (!cancelled) {
          setDays(res.days);
          setBody(res.body);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  const primary = METRICS.find((m) => m.key === primaryKey) ?? METRICS[0]!;
  const overlay = overlayKey === "none" ? null : METRICS.find((m) => m.key === overlayKey) ?? null;

  const chartData = days.map((d) => ({
    date: d.date,
    label: fmtShortDate(d.date),
    primary: primary.pick(d),
    overlay: overlay ? overlay.pick(d) : null,
  }));

  const validPrimary = chartData.filter((d): d is typeof d & { primary: number } => d.primary !== null);
  const avgVal =
    validPrimary.length > 0
      ? validPrimary.reduce((s, d) => s + d.primary, 0) / validPrimary.length
      : null;
  const maxPt = validPrimary.length > 0 ? validPrimary.reduce((a, b) => (b.primary > a.primary ? b : a)) : null;
  const minPt = validPrimary.length > 0 ? validPrimary.reduce((a, b) => (b.primary < a.primary ? b : a)) : null;

  const weights = body.filter((b) => b.kind === "weight");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">Trends &amp; Correlations</div>
          <h1 className="text-2xl font-semibold tracking-tight text-white mt-0.5">Longitudinal Explorer</h1>
        </div>
        <div className="flex items-center gap-1.5 bg-white/[0.04] p-1 rounded-xl border border-white/[0.07]">
          {[7, 14, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setRange(d)}
              className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition ${
                range === d ? "bg-emerald-500 text-zinc-950 font-semibold" : "text-zinc-400 hover:text-white"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Metric selector pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {METRICS.map((m) => (
            <button
              key={m.key}
              onClick={() => setPrimaryKey(m.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                primaryKey === m.key
                  ? "bg-white/10 text-white border-white/25"
                  : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
              }`}
            >
              <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: m.color }} />
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-zinc-500">Overlay:</span>
          <select
            value={overlayKey}
            onChange={(e) => setOverlayKey(e.target.value)}
            className="bg-[#121622] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="none">None</option>
            {METRICS.filter((m) => m.key !== primaryKey).map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card-surface rounded-2xl p-4">
          <div className="text-xs text-zinc-500">{range}d Average</div>
          <div className="text-xl sm:text-2xl font-semibold tabular text-white mt-1">
            {avgVal !== null ? primary.format(avgVal) : "—"}
          </div>
        </div>
        <div
          onClick={() => maxPt && onInspectDate(maxPt.date)}
          className="card-surface rounded-2xl p-4 cursor-pointer hover:border-white/15 transition"
        >
          <div className="text-xs text-zinc-500">Peak ({maxPt ? fmtShortDate(maxPt.date) : "—"})</div>
          <div className="text-xl sm:text-2xl font-semibold tabular text-emerald-300 mt-1">
            {maxPt ? primary.format(maxPt.primary) : "—"}
          </div>
        </div>
        <div
          onClick={() => minPt && onInspectDate(minPt.date)}
          className="card-surface rounded-2xl p-4 cursor-pointer hover:border-white/15 transition"
        >
          <div className="text-xs text-zinc-500">Low ({minPt ? fmtShortDate(minPt.date) : "—"})</div>
          <div className="text-xl sm:text-2xl font-semibold tabular text-zinc-300 mt-1">
            {minPt ? primary.format(minPt.primary) : "—"}
          </div>
        </div>
      </div>

      {/* Main Chart */}
      <div className="card-surface rounded-2xl p-5 sm:p-6">
        {loading ? (
          <div className="h-72 flex items-center justify-center text-sm text-zinc-500">Loading trend data...</div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: overlay ? 10 : 8, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={primary.color} stopOpacity={0.32} />
                    <stop offset="100%" stopColor={primary.color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} />
                {overlay && (
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: overlay.color, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                )}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]?.payload as (typeof chartData)[number] | undefined;
                    if (!row) return null;
                    return (
                      <div className="rounded-xl bg-[#0e121b]/95 border border-white/15 px-3 py-2 text-xs shadow-xl">
                        <div className="font-mono text-zinc-400 mb-1">{row.date}</div>
                        <div className="flex justify-between gap-4">
                          <span style={{ color: primary.color }}>{primary.label}</span>
                          <span className="font-semibold tabular text-white">
                            {row.primary !== null ? primary.format(row.primary) : "—"}
                          </span>
                        </div>
                        {overlay && (
                          <div className="flex justify-between gap-4 mt-0.5">
                            <span style={{ color: overlay.color }}>{overlay.label}</span>
                            <span className="font-semibold tabular text-white">
                              {row.overlay !== null ? overlay.format(row.overlay) : "—"}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="primary"
                  stroke={primary.color}
                  strokeWidth={2.25}
                  fill="url(#trendGrad)"
                  connectNulls
                  dot={{ r: 3, fill: primary.color, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
                {overlay && (
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="overlay"
                    stroke={overlay.color}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    connectNulls
                    dot={{ r: 2.5, fill: overlay.color }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Body Composition History */}
      {weights.length > 0 && (
        <div className="card-surface rounded-2xl p-5 sm:p-6">
          <h2 className="text-base font-semibold text-white mb-3">Body Measurements</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {weights.slice(0, 8).map((w) => (
              <div key={w.id} className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-2.5">
                <div className="text-xs text-zinc-500">{w.date}</div>
                <div className="text-lg font-semibold tabular text-white mt-0.5">
                  {w.value} <span className="text-xs text-zinc-400 font-normal">{w.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

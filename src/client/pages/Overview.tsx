import {
  Activity,
  ArrowRight,
  BatteryCharging,
  Flame,
  Footprints,
  Heart,
  Link2,
  Moon,
  Thermometer,
  Wind,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import type { OverviewResponse } from "../../shared/types.ts";
import type { NavTab } from "../components/Shell.tsx";
import { SleepHypnogram } from "../components/SleepHypnogram.tsx";
import {
  fmtDurationMins,
  fmtDurationSec,
  fmtFullDate,
  fmtKm,
  fmtNumber,
  fmtRelative,
} from "../lib/format.ts";

function MiniSpark({ data, color }: { data: Array<{ v: number | null }>; color: string }) {
  const valid = data.filter((d) => d.v !== null);
  if (valid.length < 2) return null;
  return (
    <div className="h-9 w-24">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.75}
            fill={color}
            fillOpacity={0.14}
            dot={false}
            connectNulls
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Overview({
  data,
  onNavigate,
  onInspectDate,
}: {
  data: OverviewResponse;
  onNavigate: (tab: NavTab) => void;
  onInspectDate: (date: string) => void;
}) {
  const googleSource = data.sources.find((s) => s.provider === "google_health");
  const device = data.sources.flatMap((s) => s.devices)[0];
  const today = data.today;

  if (!googleSource && data.totals.daysTracked === 0) {
    return (
      <div className="card-surface card-glow-emerald rounded-2xl p-8 max-w-xl mx-auto text-center space-y-5 mt-8">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
          <Link2 className="w-6 h-6 text-emerald-400" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-white">Connect your wearable to begin</h2>
          <p className="text-sm text-zinc-400">
            Connect Google Health (Fitbit, Fitbit Air, Pixel Watch) or configure an Apple Health webhook to pull your metrics into your private explorer and MCP endpoint.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <a
            href="/sources/google-health/connect"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-sm transition"
          >
            Connect Google Health <ArrowRight className="w-4 h-4" />
          </a>
          <button
            onClick={() => onNavigate("sources")}
            className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 text-sm font-medium border border-white/10 cursor-pointer"
          >
            Apple Health &amp; Other Sources
          </button>
        </div>
      </div>
    );
  }

  const azm = (today?.fatBurnMin ?? 0) + (today?.cardioMin ?? 0) + (today?.peakMin ?? 0);
  const tempDelta =
    today?.skinTempC !== null &&
    today?.skinTempC !== undefined &&
    today?.skinTempBaselineC !== null &&
    today?.skinTempBaselineC !== undefined
      ? today.skinTempC - today.skinTempBaselineC
      : null;

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-emerald-400/90 uppercase tracking-wider">
            {data.latestDate ? fmtFullDate(data.latestDate) : "Overview"}
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-0.5">
            Good to see you{data.user.name ? `, ${data.user.name.split(" ")[0]}` : ""}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {device && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-medium text-zinc-200">{device.deviceVersion ?? "Wearable"}</span>
              {device.batteryLevel !== undefined && (
                <span className="text-emerald-300 tabular font-semibold">{device.batteryLevel}%</span>
              )}
            </div>
          )}
          {googleSource?.lastSyncAt && (
            <span className="text-xs text-zinc-500">Synced {fmtRelative(googleSource.lastSyncAt)}</span>
          )}
          {data.latestDate && (
            <button
              onClick={() => onInspectDate(data.latestDate!)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 text-xs font-medium transition cursor-pointer"
            >
              Deep-dive Day <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4 Flagship KPI Cards with Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => data.latestDate && onInspectDate(data.latestDate)}
          className="card-surface rounded-2xl p-5 hover:border-emerald-500/30 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Footprints className="w-3.5 h-3.5 text-emerald-400" /> Steps
            </span>
            <MiniSpark data={data.recentDays.map((d) => ({ v: d.steps }))} color="#34d399" />
          </div>
          <div className="text-3xl font-semibold tabular text-white mt-2">
            {fmtNumber(today?.steps)}
          </div>
          <div className="text-xs text-zinc-400 mt-1 tabular">
            {fmtKm(today?.distanceM)} · {fmtNumber(today?.totalKcal)} kcal
          </div>
        </div>

        <div
          onClick={() => data.latestSleep && onInspectDate(data.latestSleep.date)}
          className="card-surface rounded-2xl p-5 hover:border-indigo-500/30 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-indigo-400" /> Latest Sleep
            </span>
            <MiniSpark data={data.recentDays.map((d) => ({ v: d.sleepMinutes }))} color="#818cf8" />
          </div>
          <div className="text-3xl font-semibold tabular text-white mt-2">
            {fmtDurationMins(data.latestSleep?.minutesAsleep ?? today?.sleepMinutes)}
          </div>
          <div className="text-xs text-zinc-400 mt-1 tabular">
            Deep {fmtDurationMins(data.latestSleep?.deepMinutes)} · REM {fmtDurationMins(data.latestSleep?.remMinutes)}
          </div>
        </div>

        <div
          onClick={() => onNavigate("trends")}
          className="card-surface rounded-2xl p-5 hover:border-rose-500/30 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-rose-400" /> Resting HR
            </span>
            <MiniSpark data={data.recentDays.map((d) => ({ v: d.restingHr }))} color="#fb7185" />
          </div>
          <div className="text-3xl font-semibold tabular text-white mt-2">
            {today?.restingHr !== null && today?.restingHr !== undefined
              ? `${today.restingHr}`
              : fmtNumber([...data.recentDays].reverse().find((d) => d.restingHr !== null)?.restingHr)}
            <span className="text-sm font-normal text-zinc-500 ml-1">bpm</span>
          </div>
          <div className="text-xs text-zinc-400 mt-1 tabular">
            Day range {fmtNumber(today?.hrMin)}–{fmtNumber(today?.hrMax)} bpm
          </div>
        </div>

        <div
          onClick={() => onNavigate("trends")}
          className="card-surface rounded-2xl p-5 hover:border-sky-500/30 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-400" /> HRV
            </span>
            <MiniSpark data={data.recentDays.map((d) => ({ v: d.hrvMs }))} color="#38bdf8" />
          </div>
          <div className="text-3xl font-semibold tabular text-white mt-2">
            {fmtNumber(
              today?.hrvMs ?? [...data.recentDays].reverse().find((d) => d.hrvMs !== null)?.hrvMs,
              1,
            )}
            <span className="text-sm font-normal text-zinc-500 ml-1">ms</span>
          </div>
          <div className="text-xs text-zinc-400 mt-1 tabular">
            SpO2{" "}
            {fmtNumber(
              today?.spo2Avg ?? [...data.recentDays].reverse().find((d) => d.spo2Avg !== null)?.spo2Avg,
              1,
            )}
            %
          </div>
        </div>
      </div>

      {/* Secondary Vitals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card-surface rounded-xl px-4 py-3 flex items-center gap-3">
          <Flame className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-500">Active Zone Min</div>
            <div className="text-sm font-semibold tabular text-white">{azm} min</div>
          </div>
        </div>
        <div className="card-surface rounded-xl px-4 py-3 flex items-center gap-3">
          <Wind className="w-4 h-4 text-cyan-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-500">Respiratory Rate</div>
            <div className="text-sm font-semibold tabular text-white">
              {fmtNumber(
                today?.respRate ?? [...data.recentDays].reverse().find((d) => d.respRate !== null)?.respRate,
                1,
              )}{" "}
              <span className="text-xs text-zinc-500 font-normal">br/m</span>
            </div>
          </div>
        </div>
        <div className="card-surface rounded-xl px-4 py-3 flex items-center gap-3">
          <Thermometer className="w-4 h-4 text-orange-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-500">Skin Temp Delta</div>
            <div className="text-sm font-semibold tabular text-white">
              {tempDelta !== null
                ? `${tempDelta >= 0 ? "+" : ""}${tempDelta.toFixed(2)}°C`
                : (() => {
                    const last = [...data.recentDays].reverse().find((d) => d.skinTempC !== null && d.skinTempBaselineC !== null);
                    if (!last || last.skinTempC === null || last.skinTempBaselineC === null) return "—";
                    const d = last.skinTempC - last.skinTempBaselineC;
                    return `${d >= 0 ? "+" : ""}${d.toFixed(2)}°C`;
                  })()}
            </div>
          </div>
        </div>
        <div className="card-surface rounded-xl px-4 py-3 flex items-center gap-3">
          <Activity className="w-4 h-4 text-violet-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-500">Weight</div>
            <div className="text-sm font-semibold tabular text-white">
              {data.latestBody.weightKg ? `${data.latestBody.weightKg.value} kg` : "—"}
            </div>
          </div>
        </div>
      </div>

      {/* Latest Sleep Hypnogram */}
      {data.latestSleep && (
        <div className="card-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Latest Sleep Architecture</h2>
              <p className="text-xs text-zinc-500">{fmtFullDate(data.latestSleep.date)}</p>
            </div>
            <button
              onClick={() => onInspectDate(data.latestSleep!.date)}
              className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              Inspect full day →
            </button>
          </div>
          <SleepHypnogram session={data.latestSleep} />
        </div>
      )}

      {/* Recent Workouts */}
      {data.recentWorkouts.length > 0 && (
        <div className="card-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">Recent Workouts</h2>
            <button
              onClick={() => onNavigate("workouts")}
              className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              View all ({data.totals.workoutsTracked}) →
            </button>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {data.recentWorkouts.slice(0, 4).map((w) => (
              <div
                key={w.id}
                onClick={() => onInspectDate(w.date)}
                className="py-3 flex items-center justify-between gap-4 hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-zinc-100">
                    {w.displayName ?? w.exerciseType}
                  </div>
                  <div className="text-xs text-zinc-500">{fmtFullDate(w.date)}</div>
                </div>
                <div className="flex items-center gap-4 text-xs tabular text-zinc-300">
                  <span>{fmtDurationSec(w.durationSec)}</span>
                  {w.distanceM ? <span className="hidden sm:inline">{fmtKm(w.distanceM)}</span> : null}
                  {w.caloriesKcal ? <span className="text-amber-300">{fmtNumber(w.caloriesKcal)} kcal</span> : null}
                  {w.hrAvg ? <span className="text-rose-300">{fmtNumber(w.hrAvg)} bpm</span> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

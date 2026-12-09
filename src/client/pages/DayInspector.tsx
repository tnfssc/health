import { ChevronLeft, ChevronRight, Dumbbell, Flame, Footprints, Heart, Moon } from "lucide-react";
import { useEffect, useState } from "react";
import type { DayDetailResponse } from "../../shared/types.ts";
import { DayTimeline } from "../components/DayTimeline.tsx";
import { SleepHypnogram } from "../components/SleepHypnogram.tsx";
import { api } from "../lib/api.ts";
import {
  fmtDurationMins,
  fmtDurationSec,
  fmtFullDate,
  fmtKm,
  fmtNumber,
  fmtShortDate,
} from "../lib/format.ts";

function BaselineBadge({
  value,
  baseline,
  unit,
  invertGood,
}: {
  value: number | null | undefined;
  baseline: number | null | undefined;
  unit: string;
  invertGood?: boolean;
}) {
  if (value === null || value === undefined || baseline === null || baseline === undefined) return null;
  const diff = value - baseline;
  const good = invertGood ? diff <= 0 : diff >= 0;
  return (
    <span
      className={`text-[11px] tabular px-1.5 py-0.5 rounded-md ${
        Math.abs(diff) < 0.05
          ? "bg-zinc-800 text-zinc-400"
          : good
            ? "bg-emerald-500/15 text-emerald-300"
            : "bg-amber-500/15 text-amber-300"
      }`}
    >
      {diff >= 0 ? "+" : ""}
      {Math.abs(diff) < 10 ? diff.toFixed(1) : Math.round(diff)}
      {unit} vs 30d
    </span>
  );
}

export function DayInspector({
  selectedDate,
  onSelectDate,
}: {
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const [data, setData] = useState<DayDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .day(selectedDate)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  if (loading && !data) {
    return <div className="py-16 text-center text-sm text-zinc-500">Loading day timeline...</div>;
  }
  if (!data) return null;

  const m = data.metric;

  return (
    <div className="space-y-6">
      {/* Date Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">Day Inspector</div>
          <h1 className="text-2xl font-semibold tracking-tight text-white mt-0.5">
            {fmtFullDate(data.date)}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onSelectDate(data.prevDate)}
            className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] cursor-pointer"
            title="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={data.date}
            onChange={(e) => e.target.value && onSelectDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-sm text-zinc-100 tabular"
          />
          <button
            onClick={() => onSelectDate(data.nextDate)}
            className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] cursor-pointer"
            title="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick jump pills for recent days */}
      {data.availableDates.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {data.availableDates.slice(0, 14).map((d) => (
            <button
              key={d}
              onClick={() => onSelectDate(d)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium tabular transition cursor-pointer ${
                d === data.date
                  ? "bg-emerald-500 text-zinc-950 font-semibold"
                  : "bg-white/[0.04] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]"
              }`}
            >
              {fmtShortDate(d)}
            </button>
          ))}
        </div>
      )}

      {/* Daily Summary vs 30-day Baselines */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="card-surface rounded-2xl p-4 space-y-1.5">
          <div className="text-xs text-zinc-400 flex items-center gap-1.5">
            <Footprints className="w-3.5 h-3.5 text-emerald-400" /> Steps &amp; Distance
          </div>
          <div className="text-2xl font-semibold tabular text-white">{fmtNumber(m?.steps)}</div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500">{fmtKm(m?.distanceM)}</span>
            <BaselineBadge value={m?.steps} baseline={data.baselines.steps30d} unit="" />
          </div>
        </div>

        <div className="card-surface rounded-2xl p-4 space-y-1.5">
          <div className="text-xs text-zinc-400 flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-rose-400" /> Heart &amp; Resting
          </div>
          <div className="text-2xl font-semibold tabular text-white">
            {fmtNumber(m?.restingHr)} <span className="text-xs text-zinc-500 font-normal">bpm RHR</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500">
              avg {fmtNumber(m?.hrAvg)} ({fmtNumber(m?.hrMin)}–{fmtNumber(m?.hrMax)})
            </span>
            <BaselineBadge value={m?.restingHr} baseline={data.baselines.restingHr30d} unit="" invertGood />
          </div>
        </div>

        <div className="card-surface rounded-2xl p-4 space-y-1.5">
          <div className="text-xs text-zinc-400 flex items-center gap-1.5">
            <Moon className="w-3.5 h-3.5 text-sky-400" /> HRV &amp; Recovery
          </div>
          <div className="text-2xl font-semibold tabular text-white">
            {fmtNumber(m?.hrvMs, 1)} <span className="text-xs text-zinc-500 font-normal">ms</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500">SpO2 {fmtNumber(m?.spo2Avg, 1)}%</span>
            <BaselineBadge value={m?.hrvMs} baseline={data.baselines.hrv30d} unit="ms" />
          </div>
        </div>

        <div className="card-surface rounded-2xl p-4 space-y-1.5">
          <div className="text-xs text-zinc-400 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-400" /> Energy &amp; Zones
          </div>
          <div className="text-2xl font-semibold tabular text-white">
            {fmtNumber(m?.totalKcal)} <span className="text-xs text-zinc-500 font-normal">kcal</span>
          </div>
          <div className="text-xs text-zinc-500 tabular">
            FB {m?.fatBurnMin ?? 0}m · Cardio {m?.cardioMin ?? 0}m · Peak {m?.peakMin ?? 0}m
          </div>
        </div>
      </div>

      {/* 24-Hour Interactive Intraday Timeline */}
      <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">24-Hour Biometric Timeline</h2>
            <p className="text-xs text-zinc-500">
              15-minute Heart Rate curve (rose), step bursts (emerald bars), and shaded workout windows
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-rose-400 rounded" /> Heart Rate
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-500/40 rounded-sm" /> Steps
            </span>
          </div>
        </div>
        <DayTimeline buckets={data.intraday} workouts={data.workouts} />
      </div>

      {/* Sleep Hypnogram(s) for this date */}
      <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Sleep Architecture</h2>
            <p className="text-xs text-zinc-500">
              {data.sleepSessions.length > 0
                ? `${data.sleepSessions.length} session(s) recorded`
                : "No sleep session recorded for this wake date"}
            </p>
          </div>
          {m?.sleepMinutes !== null && m?.sleepMinutes !== undefined && (
            <BaselineBadge value={m.sleepMinutes} baseline={data.baselines.sleep30d} unit="m" />
          )}
        </div>
        {data.sleepSessions.length > 0 ? (
          <div className="space-y-6">
            {data.sleepSessions.map((s) => (
              <SleepHypnogram key={s.id} session={s} />
            ))}
          </div>
        ) : (
          <div className="text-xs text-zinc-500 py-4">
            {m?.sleepMinutes ? `Summary total: ${fmtDurationMins(m.sleepMinutes)}` : "No sleep data on this date."}
          </div>
        )}
      </div>

      {/* Nightly Vitals & Workouts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Nightly Biometrics</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
              <div className="text-zinc-500">Deep Sleep RMSSD</div>
              <div className="text-base font-semibold tabular text-white mt-0.5">
                {fmtNumber(m?.hrvDeepRmssd, 1)} ms
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
              <div className="text-zinc-500">Non-REM Heart Rate</div>
              <div className="text-base font-semibold tabular text-white mt-0.5">
                {fmtNumber(m?.hrvNonRemHr)} bpm
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
              <div className="text-zinc-500">SpO2 Range</div>
              <div className="text-base font-semibold tabular text-white mt-0.5">
                {m?.spo2Avg !== null && m?.spo2Avg !== undefined
                  ? `${m.spo2Avg.toFixed(1)}% (${m.spo2Min ?? "—"}–${m.spo2Max ?? "—"})`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
              <div className="text-zinc-500">Skin Temperature</div>
              <div className="text-base font-semibold tabular text-white mt-0.5">
                {m?.skinTempC !== null && m?.skinTempC !== undefined
                  ? `${m.skinTempC.toFixed(2)}°C`
                  : "—"}
                {m?.skinTempBaselineC !== null && m?.skinTempBaselineC !== undefined && m?.skinTempC !== null && m?.skinTempC !== undefined && (
                  <span className="text-[11px] text-zinc-400 ml-1.5">
                    ({m.skinTempC - m.skinTempBaselineC >= 0 ? "+" : ""}
                    {(m.skinTempC - m.skinTempBaselineC).toFixed(2)}°)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="card-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-emerald-400" /> Workouts ({data.workouts.length})
          </h3>
          {data.workouts.length === 0 ? (
            <div className="text-xs text-zinc-500 py-6 text-center">No workouts logged on {data.date}.</div>
          ) : (
            <div className="space-y-2.5">
              {data.workouts.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-medium text-white">
                      {w.displayName ?? w.exerciseType}
                    </div>
                    <div className="text-xs text-zinc-500 tabular">
                      {fmtDurationSec(w.durationSec)}
                      {w.distanceM ? ` · ${fmtKm(w.distanceM)}` : ""}
                      {w.caloriesKcal ? ` · ${fmtNumber(w.caloriesKcal)} kcal` : ""}
                    </div>
                  </div>
                  {w.hrAvg && (
                    <div className="text-right text-xs tabular">
                      <div className="text-rose-300 font-semibold">{fmtNumber(w.hrAvg)} bpm</div>
                      {w.hrMax && <div className="text-zinc-500">max {w.hrMax}</div>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

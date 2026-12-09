import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { IntradayBucket, Workout } from "../../shared/types.ts";
import { fmtMinuteOfDay } from "../lib/format.ts";

export function DayTimeline({
  buckets,
  workouts,
}: {
  buckets: IntradayBucket[];
  workouts: Workout[];
}) {
  if (buckets.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-center rounded-xl bg-white/[0.02] border border-white/[0.06] px-4">
        <div className="text-sm text-zinc-300 font-medium">No 15-minute intraday data cached for this day</div>
        <div className="text-xs text-zinc-500 mt-1">
          Intraday curves are synced for the last 7–14 days. Hit Sync Wearable Now to pull recent intraday activity.
        </div>
      </div>
    );
  }

  const data = buckets.map((b) => ({
    minute: b.minuteOfDay,
    label: fmtMinuteOfDay(b.minuteOfDay),
    hrAvg: b.hrAvg,
    hrRange: b.hrMin !== null && b.hrMax !== null ? [b.hrMin, b.hrMax] : null,
    hrMin: b.hrMin,
    hrMax: b.hrMax,
    steps: b.steps ?? 0,
  }));

  // Map workouts to minute-of-day bands for shaded overlay
  const workoutBands = workouts
    .map((w) => {
      const firstBucket = buckets[0];
      if (!firstBucket) return null;
      // Estimate local offset from first bucket
      const bucketUtcMin =
        new Date(firstBucket.bucketTime).getUTCHours() * 60 +
        new Date(firstBucket.bucketTime).getUTCMinutes();
      let offsetMin = firstBucket.minuteOfDay - bucketUtcMin;
      if (offsetMin < -720) offsetMin += 1440;
      if (offsetMin > 720) offsetMin -= 1440;

      const s = new Date(Date.parse(w.startTime) + offsetMin * 60_000);
      const e = new Date(Date.parse(w.endTime) + offsetMin * 60_000);
      const sMin = s.getUTCHours() * 60 + s.getUTCMinutes();
      const eMin = e.getUTCHours() * 60 + e.getUTCMinutes();
      return { id: w.id, name: w.displayName ?? w.exerciseType, sMin, eMin: Math.max(sMin + 15, eMin) };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="hrFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#fb7185" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
          <XAxis
            dataKey="minute"
            type="number"
            domain={[0, 1425]}
            ticks={[0, 180, 360, 540, 720, 900, 1080, 1260, 1425]}
            tickFormatter={(m: number) => fmtMinuteOfDay(m)}
            tick={{ fill: "#71717a", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            yAxisId="hr"
            domain={["dataMin - 8", "dataMax + 10"]}
            tick={{ fill: "#71717a", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis yAxisId="steps" orientation="right" hide domain={[0, "dataMax * 2.5"]} />

          {workoutBands.map((b) => (
            <ReferenceArea
              key={b.id}
              yAxisId="hr"
              x1={b.sMin}
              x2={b.eMin}
              fill="#34d399"
              fillOpacity={0.14}
              stroke="#34d399"
              strokeOpacity={0.35}
            />
          ))}

          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0]?.payload as (typeof data)[number] | undefined;
              if (!row) return null;
              return (
                <div className="rounded-xl bg-[#0e121b]/95 border border-white/15 px-3 py-2 text-xs shadow-xl backdrop-blur">
                  <div className="font-mono text-zinc-400 mb-1">{row.label} (15m window)</div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-rose-300">Heart Rate</span>
                    <span className="font-semibold tabular text-white">
                      {row.hrAvg !== null ? `${Math.round(row.hrAvg)} bpm` : "—"}
                      {row.hrMin !== null && row.hrMax !== null ? (
                        <span className="text-zinc-400 font-normal"> ({row.hrMin}–{row.hrMax})</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 mt-0.5">
                    <span className="text-emerald-300">Steps</span>
                    <span className="font-semibold tabular text-white">{row.steps.toLocaleString()}</span>
                  </div>
                </div>
              );
            }}
          />

          <Bar yAxisId="steps" dataKey="steps" fill="#10b981" fillOpacity={0.32} radius={[3, 3, 0, 0]} barSize={7} />
          <Area
            yAxisId="hr"
            type="monotone"
            dataKey="hrAvg"
            stroke="#fb7185"
            strokeWidth={2}
            fill="url(#hrFill)"
            dot={false}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

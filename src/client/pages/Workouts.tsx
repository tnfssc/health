import { Download, Dumbbell, Flame, Heart, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import type { Workout } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { fmtDurationSec, fmtFullDate, fmtKm, fmtNumber } from "../lib/format.ts";

export function Workouts({ onInspectDate }: { onInspectDate: (date: string) => void }) {
  const [list, setList] = useState<Workout[]>([]);
  const [filter, setFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .workouts()
      .then((res) => setList(res.workouts))
      .finally(() => setLoading(false));
  }, []);

  const types = ["ALL", ...Array.from(new Set(list.map((w) => w.exerciseType)))];
  const filtered = filter === "ALL" ? list : list.filter((w) => w.exerciseType === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">Exercise Log</div>
          <h1 className="text-2xl font-semibold tracking-tight text-white mt-0.5">Workouts</h1>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition ${
                filter === t
                  ? "bg-emerald-500 text-zinc-950 font-semibold"
                  : "bg-white/[0.04] text-zinc-400 hover:text-white"
              }`}
            >
              {t === "ALL" ? `All (${list.length})` : t}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-zinc-500">Loading workouts...</div>
      ) : filtered.length === 0 ? (
        <div className="card-surface rounded-2xl p-10 text-center text-sm text-zinc-500">
          No workouts recorded yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((w) => (
            <div key={w.id} className="card-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                    <Dumbbell className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <div className="font-semibold text-white">
                      {w.displayName ?? w.exerciseType}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {fmtFullDate(w.date)} {w.deviceName ? `· ${w.deviceName}` : ""}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-white/[0.05] text-zinc-300">
                  {fmtDurationSec(w.durationSec)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                  <div className="text-zinc-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-400" /> Distance
                  </div>
                  <div className="font-semibold tabular text-white mt-0.5">{fmtKm(w.distanceM)}</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                  <div className="text-zinc-500 flex items-center gap-1">
                    <Flame className="w-3 h-3 text-amber-400" /> Calories
                  </div>
                  <div className="font-semibold tabular text-white mt-0.5">
                    {fmtNumber(w.caloriesKcal)} kcal
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                  <div className="text-zinc-500 flex items-center gap-1">
                    <Heart className="w-3 h-3 text-rose-400" /> Avg / Max HR
                  </div>
                  <div className="font-semibold tabular text-white mt-0.5">
                    {fmtNumber(w.hrAvg)} / {fmtNumber(w.hrMax)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
                <button
                  onClick={() => onInspectDate(w.date)}
                  className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                >
                  Inspect day timeline →
                </button>
                {w.hasGps && (
                  <a
                    href={`/api/workouts/${encodeURIComponent(w.externalId)}/tcx`}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100"
                  >
                    <Download className="w-3.5 h-3.5" /> Export TCX
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

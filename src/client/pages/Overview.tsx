import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { OverviewResponse } from "../../shared/types.ts";
import type { NavTab } from "../components/Shell.tsx";
import { SleepHypnogram } from "../components/SleepHypnogram.tsx";
import { Sparkline } from "../components/Sparkline.tsx";
import { Strip, StripCell } from "../components/Strip.tsx";
import { Figure, PageHeader, Section } from "../components/ui.tsx";
import {
  fmtDayMonth,
  fmtDurationMins,
  fmtDurationSec,
  fmtKm,
  fmtNumber,
  fmtRelative,
  fmtShortDate,
  fmtSigned,
  fmtWeekday,
  greeting,
  lastValue,
} from "../lib/format.ts";

function Battery({ level }: { level: number }) {
  const pct = Math.max(0, Math.min(100, level));
  return (
    <span className="inline-flex items-center gap-[3px]" aria-label={`Battery ${pct}%`}>
      <span className="relative h-[9px] w-[20px] rounded-[2.5px] border border-paper/40 p-[1.5px]">
        <span
          className="block h-full rounded-[1px]"
          style={{ width: `${pct}%`, background: pct <= 20 ? "var(--color-warn)" : "var(--color-paper)" }}
        />
      </span>
      <span className="h-[4px] w-[1.5px] rounded-r-sm bg-paper/40" />
    </span>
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
  const recent = data.recentDays;
  const firstName = data.user.name?.split(" ")[0];

  if (!googleSource && data.totals.daysTracked === 0) {
    return (
      <div className="space-y-14">
        <PageHeader eyebrow="Getting started" title={<>{greeting()}{firstName ? `, ${firstName}` : ""}.</>} />
        <div className="grid gap-10 border-t border-line pt-10 md:grid-cols-[1fr_1.1fr]">
          <div className="space-y-4">
            <div className="eyebrow">01 · Connect a source</div>
            <p className="font-serif text-[30px] leading-[1.1] text-paper">
              Nothing to read yet. Connect your wearable and this page becomes your daily instrument.
            </p>
          </div>
          <div className="space-y-6">
            <p className="text-[14px] leading-relaxed text-muted">
              Google Health covers Fitbit, Fitbit Air and Pixel Watch with read-only scopes. iPhone and Apple Watch data can
              be pushed through a private webhook instead.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="/sources/google-health/connect"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-signal px-5 text-[13px] font-medium text-signal-ink transition-transform hover:bg-[#e2f78f] active:scale-[0.97]"
              >
                Connect Google Health <ArrowRight className="h-4 w-4" />
              </a>
              <button
                onClick={() => onNavigate("sources")}
                className="inline-flex h-10 items-center rounded-full border border-line-strong px-5 text-[13px] text-paper transition-colors hover:bg-white/[0.03]"
              >
                Apple Health &amp; other sources
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const azm = (today?.fatBurnMin ?? 0) + (today?.cardioMin ?? 0) + (today?.peakMin ?? 0);
  const rhr = today?.restingHr ?? lastValue(recent, (d) => d.restingHr);
  const hrv = today?.hrvMs ?? lastValue(recent, (d) => d.hrvMs);
  const spo2 = today?.spo2Avg ?? lastValue(recent, (d) => d.spo2Avg);
  const resp = today?.respRate ?? lastValue(recent, (d) => d.respRate);
  const tempDelta = (() => {
    if (today?.skinTempC != null && today?.skinTempBaselineC != null) return today.skinTempC - today.skinTempBaselineC;
    const last = [...recent].reverse().find((d) => d.skinTempC !== null && d.skinTempBaselineC !== null);
    return last && last.skinTempC !== null && last.skinTempBaselineC !== null ? last.skinTempC - last.skinTempBaselineC : null;
  })();

  const latestDate = data.latestDate;

  return (
    <div className="space-y-14">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" />
            Today
            {latestDate && <span style={{ viewTransitionName: "hero-date" }} className="text-muted">· {fmtWeekday(latestDate)} {fmtDayMonth(latestDate)}</span>}
          </span>
        }
        title={
          <>
            {greeting()}
            {firstName ? <span className="italic text-muted">, {firstName}</span> : ""}.
          </>
        }
        aside={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 font-mono text-[11px] text-muted">
            {device && (
              <span className="flex items-center gap-2.5">
                <span className="text-paper">{device.deviceVersion ?? device.deviceType ?? "Wearable"}</span>
                {device.batteryLevel !== undefined && (
                  <span className="flex items-center gap-1.5 tabular">
                    <Battery level={device.batteryLevel} />
                    {device.batteryLevel}%
                  </span>
                )}
              </span>
            )}
            {googleSource && <span>synced {fmtRelative(googleSource.lastSyncAt).toLowerCase()}</span>}
            {latestDate && (
              <button
                onClick={() => onInspectDate(latestDate)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 font-sans text-[12px] text-paper transition-colors hover:bg-white/[0.03] active:scale-[0.97]"
              >
                What happened today <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        }
      />

      {/* Primary readouts */}
      <Strip>
        <StripCell
          label="Steps"
          swatch="var(--color-steps)"
          onClick={() => latestDate && onInspectDate(latestDate)}
          aside={<Sparkline values={recent.map((d) => d.steps)} color="var(--color-steps)" width={72} height={22} />}
          foot={
            <>
              {fmtKm(today?.distanceM)} · {fmtNumber(today?.totalKcal)} kcal
            </>
          }
        >
          <Figure value={fmtNumber(today?.steps)} />
        </StripCell>
        <StripCell
          label="Sleep"
          swatch="var(--color-sleep)"
          onClick={() => data.latestSleep && onInspectDate(data.latestSleep.date)}
          aside={<Sparkline values={recent.map((d) => d.sleepMinutes)} color="var(--color-sleep)" width={72} height={22} />}
          foot={
            <>
              deep {fmtDurationMins(data.latestSleep?.deepMinutes)} · rem {fmtDurationMins(data.latestSleep?.remMinutes)}
            </>
          }
        >
          <Figure value={fmtDurationMins(data.latestSleep?.minutesAsleep ?? today?.sleepMinutes)} />
        </StripCell>
        <StripCell
          label="Resting HR"
          swatch="var(--color-hr)"
          onClick={() => onNavigate("trends")}
          aside={<Sparkline values={recent.map((d) => d.restingHr)} color="var(--color-hr)" width={72} height={22} />}
          foot={
            <>
              range {fmtNumber(today?.hrMin)}–{fmtNumber(today?.hrMax)}
            </>
          }
        >
          <Figure value={fmtNumber(rhr)} unit="bpm" />
        </StripCell>
        <StripCell
          label="HRV"
          swatch="var(--color-hrv)"
          onClick={() => onNavigate("trends")}
          aside={<Sparkline values={recent.map((d) => d.hrvMs)} color="var(--color-hrv)" width={72} height={22} />}
          foot={<>SpO₂ {fmtNumber(spo2, 1)}%</>}
        >
          <Figure value={fmtNumber(hrv, 1)} unit="ms" />
        </StripCell>
      </Strip>

      {/* Last night + secondary vitals */}
      <div className="grid gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1fr)_260px]">
        {data.latestSleep ? (
          <Section
            title="Last night"
            meta={`${fmtWeekday(data.latestSleep.date)} ${fmtShortDate(data.latestSleep.date)}`}
            action={
              <button
                onClick={() => onInspectDate(data.latestSleep!.date)}
                className="inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-paper"
              >
                Full day <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <SleepHypnogram session={data.latestSleep} vtHero />
          </Section>
        ) : (
          <Section title="Last night">
            <p className="text-[13px] text-faint">No sleep session recorded yet.</p>
          </Section>
        )}

        <Section title="Vitals">
          <dl className="divide-y divide-line">
            {(
              [
                ["Active zone", `${azm}`, "min", "var(--color-zones)"],
                ["Respiration", fmtNumber(resp, 1), "br/min", "var(--color-resp)"],
                ["Skin temp", tempDelta !== null ? `${fmtSigned(tempDelta, 2)}` : "—", "°C vs base", "var(--color-temp)"],
                ["Weight", data.latestBody.weightKg ? `${data.latestBody.weightKg.value}` : "—", "kg", "var(--color-paper)"],
              ] as const
            ).map(([k, v, u, c]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 py-3 first:pt-0">
                <dt className="flex items-center gap-2 text-[12.5px] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
                  {k}
                </dt>
                <dd className="flex items-baseline gap-1.5">
                  <span className="tabular text-[17px] font-light tracking-[-0.02em] text-paper">{v}</span>
                  <span className="font-mono text-[10.5px] text-faint">{u}</span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-4 font-mono text-[10.5px] text-faint">
            <div>
              <div className="tabular text-[15px] text-paper">{data.totals.daysTracked}</div>days
            </div>
            <div>
              <div className="tabular text-[15px] text-paper">{data.totals.sleepNights}</div>nights
            </div>
            <div>
              <div className="tabular text-[15px] text-paper">{data.totals.workoutsTracked}</div>workouts
            </div>
          </div>
        </Section>
      </div>

      {data.recentWorkouts.length > 0 && (
        <Section
          title="Recent sessions"
          meta={`${data.totals.workoutsTracked} logged`}
          action={
            <button
              onClick={() => onNavigate("workouts")}
              className="inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-paper"
            >
              All workouts <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <div className="-mx-3 divide-y divide-line">
            {data.recentWorkouts.slice(0, 4).map((w) => (
              <button
                key={w.id}
                onClick={() => onInspectDate(w.date)}
                className="group grid w-full grid-cols-[52px_1fr_auto] items-center gap-4 rounded-lg px-3 py-3.5 text-left transition-colors hover:bg-white/[0.02]"
              >
                <span className="font-mono text-[11px] uppercase leading-tight text-faint">
                  {fmtWeekday(w.date)}
                  <br />
                  <span className="text-muted">{fmtShortDate(w.date)}</span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] text-paper">{w.displayName ?? w.exerciseType}</span>
                  <span className="mt-0.5 block font-mono text-[11px] tabular text-faint sm:hidden">
                    {fmtDurationSec(w.durationSec)}
                    {w.hrAvg ? ` · ${fmtNumber(w.hrAvg)} bpm` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-6 font-mono text-[11.5px] tabular text-muted">
                  <span className="hidden sm:inline">{fmtDurationSec(w.durationSec)}</span>
                  <span className="hidden md:inline">{w.distanceM ? fmtKm(w.distanceM) : "—"}</span>
                  <span className="hidden sm:inline">{w.caloriesKcal ? `${fmtNumber(w.caloriesKcal)} kcal` : "—"}</span>
                  <span className="hidden sm:inline">{w.hrAvg ? `${fmtNumber(w.hrAvg)} bpm` : "—"}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-faint transition-colors group-hover:text-paper" />
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

// Single-tool virtual CLI for MCP (`health({ command })`).
// Self-documenting, compact, token-efficient, and supports `--json` on any command.

import type { DailyMetric } from "../../shared/types.ts";
import type { AppEnv } from "../env.ts";
import {
  getBodyMeasurements,
  getConnectedSources,
  getDailyMetricsRange,
  getDayDetail,
  getIntradayForDate,
  getSleepSessionsWithStages,
  getUserProfile,
  getWorkoutsList,
  syncUserSources,
} from "../sync/engine.ts";

export type ParsedCli = {
  cmd: string;
  args: string[];
  flags: Record<string, string | boolean>;
};

export function parseCliCommand(input: string): ParsedCli {
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input.trim())) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3] ?? "");
  }
  if (tokens.length === 0) return { cmd: "help", args: [], flags: {} };

  // Allow users/LLMs to optionally prefix with `health ...`
  let idx = 0;
  if (tokens[0]?.toLowerCase() === "health" && tokens.length > 1) idx = 1;

  const cmd = (tokens[idx] ?? "help").toLowerCase();
  const args: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = idx + 1; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.startsWith("--")) {
      const eq = t.indexOf("=");
      if (eq !== -1) {
        flags[t.slice(2, eq)] = t.slice(eq + 1);
      } else {
        const key = t.slice(2);
        const next = tokens[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          // Boolean-only flags shouldn't swallow positional args
          if (key === "json" || key === "stages" || key === "intraday" || key === "raw") {
            flags[key] = true;
          } else {
            flags[key] = next;
            i++;
          }
        } else {
          flags[key] = true;
        }
      }
    } else if (t === "-h") {
      flags["help"] = true;
    } else {
      args.push(t);
    }
  }

  return { cmd, args, flags };
}

function fmtMins(mins: number | null | undefined): string {
  if (mins === null || mins === undefined) return "-";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function fmtNum(v: number | null | undefined, suffix = "", digits = 0): string {
  if (v === null || v === undefined) return "-";
  const n = digits > 0 ? v.toFixed(digits) : Math.round(v).toLocaleString("en-US");
  return `${n}${suffix}`;
}

function fmtTimeClock(iso: string, offsetSec = 0): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const d = new Date(ms + offsetSec * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

function sparkline(values: number[]): string {
  if (values.length === 0) return "";
  const blocks = "▁▂▃▄▅▆▇█";
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return blocks[3]!.repeat(values.length);
  return values
    .map((v) => {
      const idx = Math.min(7, Math.max(0, Math.round(((v - min) / (max - min)) * 7)));
      return blocks[idx];
    })
    .join("");
}

function parseRange(arg?: string): { startDate?: string; endDate?: string } | null {
  if (!arg || !arg.includes("..")) return null;
  const [a, b] = arg.split("..");
  if (!a || !b) return null;
  return { startDate: a, endDate: b };
}

function avg(vals: Array<number | null | undefined>): number | null {
  const xs = vals.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (xs.length === 0) return null;
  return Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;
}

const SUBCOMMAND_HELP: Record<string, string> = {
  today: `today [--json]\n  Full snapshot of the latest tracked day: steps, distance, calories, active zones, sleep, resting HR, HRV, SpO2, skin temp, workouts, and device battery.`,
  day: `day <YYYY-MM-DD> [--json]\n  Deep dive into what happened on a specific date: daily vitals vs 30d baselines, sleep stages, workouts, and hourly heart rate + step timeline.`,
  summary: `summary [--days N | START..END] [--json]\n  Compact daily table (default 7 days). Example: summary --days 14  or  summary 2026-12-01..2026-12-10`,
  sleep: `sleep [--days N | YYYY-MM-DD] [--stages] [--json]\n  Nightly sleep durations & stage totals. Pass --stages for exact minute-by-minute stage transitions.`,
  vitals: `vitals [--days N] [--json]\n  Resting HR, HRV (avg + deep RMSSD), SpO2, respiratory rate, and skin temperature vs 30d baseline.`,
  hr: `hr [YYYY-MM-DD] [--intraday] [--json]\n  Daily HR min/avg/max, or 15-minute intraday heart-rate & step buckets with --intraday.`,
  workouts: `workouts [--limit N] [--json]\n  Recent workouts with start/end time, duration, type, distance, calories, and heart rate.`,
  body: `body [--json]\n  Weight and height measurements with trend delta.`,
  trends: `trends <metric> [--days N] [--json]\n  Metric trend analysis with avg, min, max, best day, and sparkline.\n  Metrics: steps, sleep, rhr, hrv, spo2, resp, calories, distance, azm, hr`,
  compare: `compare <START1..END1> <START2..END2> [--json]\n  Side-by-side comparison of averages between two date ranges.`,
  sources: `sources [--json]\n  Connected wearable data sources, paired devices, battery level, and last sync timestamp.`,
  sync: `sync [--days N] [--json]\n  Pull fresh data from connected sources right now (default 14 days daily + 7 days intraday).`,
};

export async function runHealthCli(
  env: AppEnv,
  userId: string,
  rawCommand: string,
): Promise<string> {
  const { cmd, args, flags } = parseCliCommand(rawCommand);
  const asJson = Boolean(flags["json"]);

  if (cmd === "help" || flags["help"]) {
    const topic = cmd === "help" ? args[0]?.toLowerCase() : cmd;
    if (topic && SUBCOMMAND_HELP[topic]) {
      return SUBCOMMAND_HELP[topic]!;
    }
    const [profile, sources, recent] = await Promise.all([
      getUserProfile(env, userId),
      getConnectedSources(env, userId),
      getDailyMetricsRange(env, userId, { limit: 90 }),
    ]);
    const oldest = recent[recent.length - 1]?.date ?? "none";
    const newest = recent[0]?.date ?? "none";
    const srcText =
      sources.length > 0
        ? sources.map((s) => `${s.provider} (${s.status})`).join(", ")
        : "none connected (visit web app -> Sources)";

    if (asJson) {
      return JSON.stringify(
        {
          commands: Object.keys(SUBCOMMAND_HELP),
          timezone: profile?.timezone ?? "UTC",
          sources: sources.map((s) => ({ provider: s.provider, status: s.status, lastSyncAt: s.lastSyncAt })),
          dateRange: { oldest, newest, daysTracked: recent.length },
        },
        null,
        2,
      );
    }

    return [
      `# Health CLI (read-only personal wearable telemetry)`,
      `Timezone: ${profile?.timezone ?? "UTC"} | Sources: ${srcText} | Data: ${oldest} .. ${newest} (${recent.length} days)`,
      ``,
      `Commands (append --json to any command for structured JSON):`,
      `  today                            Latest day full snapshot + device status`,
      `  day <YYYY-MM-DD>                 Deep dive into one day (vitals, sleep, workouts, hourly timeline)`,
      `  summary [--days N | A..B]        Daily metrics table (default 7d)`,
      `  sleep [--days N | DATE] [--stages]  Sleep nights & minute-level hypnogram stages`,
      `  vitals [--days N]                RHR, HRV, SpO2, respiratory rate, skin temp`,
      `  hr [YYYY-MM-DD] [--intraday]     Daily HR or 15-min intraday HR + step buckets`,
      `  workouts [--limit N]             Logged workouts & exercise sessions`,
      `  body                             Weight & height measurements`,
      `  trends <metric> [--days N]       Trend stats & sparkline (steps|sleep|rhr|hrv|spo2|resp|calories|distance|azm|hr)`,
      `  compare <A..B> <C..D>            Compare two date ranges side by side`,
      `  sources                          Connected providers, paired devices & battery`,
      `  sync [--days N]                  Fetch latest data from connected sources now`,
      `  help <command>                   Detailed help for a specific command`,
    ].join("\n");
  }

  if (cmd === "sources") {
    const sources = await getConnectedSources(env, userId);
    if (asJson) return JSON.stringify({ sources }, null, 2);
    if (sources.length === 0) return "No health sources connected yet. Connect Google Health in the web app under Sources.";
    return sources
      .map((s) => {
        const synced = s.lastSyncAt ? new Date(s.lastSyncAt).toISOString() : "never";
        const devs =
          s.devices.length > 0
            ? s.devices
                .map(
                  (d) =>
                    `  - ${d.deviceVersion ?? d.deviceType ?? "Device"} | battery: ${d.batteryLevel ?? "?"}% (${d.batteryStatus ?? "-"}) | last device sync: ${d.lastSyncTime ?? "-"}`,
                )
                .join("\n")
            : "  - (no paired devices reported)";
        return `${s.provider} [${s.status}] | last sync: ${synced}${s.lastSyncError ? ` | error: ${s.lastSyncError}` : ""}\n${devs}`;
      })
      .join("\n\n");
  }

  if (cmd === "sync") {
    const days = Math.min(Math.max(Number(flags["days"] ?? 14) || 14, 1), 90);
    const results = await syncUserSources(env, userId, { days, intradayDays: Math.min(days, 7) });
    if (asJson) return JSON.stringify({ results }, null, 2);
    if (results.length === 0) return "No connected cloud sources to sync.";
    return results
      .map((r) =>
        r.ok
          ? `✓ ${r.provider}: ${JSON.stringify(r.detail)}`
          : `✗ ${r.provider}: ${r.error ?? "failed"}`,
      )
      .join("\n");
  }

  if (cmd === "today" || cmd === "day") {
    const targetDate = cmd === "day" ? args[0] : undefined;
    const [detail, sources] = await Promise.all([
      getDayDetail(env, userId, targetDate),
      getConnectedSources(env, userId),
    ]);
    if (asJson) return JSON.stringify({ ...detail, sources }, null, 2);

    const m = detail.metric;
    const lines: string[] = [`# ${detail.date}${cmd === "today" ? " (Latest Day)" : ""}`];
    if (!m) {
      lines.push(`No metrics recorded for ${detail.date}. Available recent dates: ${detail.availableDates.slice(0, 7).join(", ") || "none"}`);
      return lines.join("\n");
    }

    const azm = (m.fatBurnMin ?? 0) + (m.cardioMin ?? 0) + (m.peakMin ?? 0);
    lines.push(
      `Activity: ${fmtNum(m.steps)} steps | ${m.distanceM !== null ? `${(m.distanceM / 1000).toFixed(2)} km` : "-"} | ${fmtNum(m.totalKcal, " kcal")} (${fmtNum(m.activeKcal, " active")}) | AZM: ${azm}m (FatBurn ${m.fatBurnMin ?? 0}m, Cardio ${m.cardioMin ?? 0}m, Peak ${m.peakMin ?? 0}m)`,
    );
    lines.push(
      `Heart: avg ${fmtNum(m.hrAvg, " bpm")} (min ${fmtNum(m.hrMin)} / max ${fmtNum(m.hrMax)}) | Resting HR: ${fmtNum(m.restingHr, " bpm")} (30d avg ${fmtNum(detail.baselines.restingHr30d)})`,
    );
    lines.push(
      `Recovery: HRV ${fmtNum(m.hrvMs, " ms", 1)} (30d avg ${fmtNum(detail.baselines.hrv30d, " ms", 1)}${m.hrvDeepRmssd !== null ? `, deep RMSSD ${m.hrvDeepRmssd} ms` : ""}) | SpO2 ${fmtNum(m.spo2Avg, "%", 1)} | Resp ${fmtNum(m.respRate, " br/m", 1)}`,
    );
    if (m.skinTempC !== null) {
      const delta =
        m.skinTempBaselineC !== null
          ? ` (${m.skinTempC - m.skinTempBaselineC >= 0 ? "+" : ""}${(m.skinTempC - m.skinTempBaselineC).toFixed(2)}°C vs baseline)`
          : "";
      lines.push(`Skin Temp: ${m.skinTempC.toFixed(2)}°C${delta}`);
    }
    if (m.sleepMinutes !== null || detail.sleepSessions.length > 0) {
      const s0 = detail.sleepSessions[0];
      const window = s0 ? ` (${fmtTimeClock(s0.startTime, s0.utcOffsetSec)} -> ${fmtTimeClock(s0.endTime, s0.utcOffsetSec)})` : "";
      lines.push(
        `Sleep: ${fmtMins(m.sleepMinutes ?? s0?.minutesAsleep)}${window} | Deep ${fmtMins(m.deepMinutes ?? s0?.deepMinutes)}, REM ${fmtMins(m.remMinutes ?? s0?.remMinutes)}, Light ${fmtMins(m.lightMinutes ?? s0?.lightMinutes)}, Awake ${fmtMins(m.awakeMinutes ?? s0?.awakeMinutes)}`,
      );
    }

    if (detail.workouts.length > 0) {
      lines.push("", `Workouts (${detail.workouts.length}):`);
      for (const w of detail.workouts) {
        lines.push(
          `  - ${w.displayName ?? w.exerciseType} | ${fmtMins(w.durationSec ? w.durationSec / 60 : null)} | ${w.distanceM ? `${(w.distanceM / 1000).toFixed(2)} km` : "-"} | ${fmtNum(w.caloriesKcal, " kcal")} | avg HR ${fmtNum(w.hrAvg, " bpm")}`,
        );
      }
    }

    if (detail.intraday.length > 0) {
      // Group 15-min intraday buckets into compact hourly blocks for readable "what happened" timeline
      const byHour = new Map<number, { hrs: number[]; steps: number; maxHr: number }>();
      for (const b of detail.intraday) {
        const h = Math.floor(b.minuteOfDay / 60);
        const cur = byHour.get(h) ?? { hrs: [], steps: 0, maxHr: 0 };
        if (b.hrAvg !== null) cur.hrs.push(b.hrAvg);
        if (b.hrMax !== null && b.hrMax > cur.maxHr) cur.maxHr = b.hrMax;
        if (b.steps !== null) cur.steps += b.steps;
        byHour.set(h, cur);
      }
      lines.push("", "Hourly timeline (local):");
      for (const [h, v] of [...byHour.entries()].sort((a, b) => a[0] - b[0])) {
        const hrStr = v.hrs.length > 0 ? `${Math.round(v.hrs.reduce((a, b) => a + b, 0) / v.hrs.length)} bpm (max ${v.maxHr})` : "-";
        lines.push(`  ${String(h).padStart(2, "0")}:00  HR ${hrStr.padEnd(18)}  ${v.steps} steps`);
      }
    }

    const dev = sources.flatMap((s) => s.devices)[0];
    if (dev && cmd === "today") {
      lines.push("", `Device: ${dev.deviceVersion ?? "Wearable"} (${dev.batteryLevel ?? "?"}% battery, synced ${dev.lastSyncTime ?? "-"})`);
    }
    return lines.join("\n");
  }

  if (cmd === "summary") {
    const range = parseRange(args[0]);
    const days = Math.min(Math.max(Number(flags["days"] ?? 7) || 7, 1), 90);
    const rows = await getDailyMetricsRange(
      env,
      userId,
      range ? { startDate: range.startDate, endDate: range.endDate, limit: 90 } : { limit: days },
    );
    if (asJson) return JSON.stringify({ days: rows }, null, 2);
    if (rows.length === 0) return "No daily metrics found for that range.";
    const header = "Date        | Steps   | Dist(km) | Kcal  | Sleep   | RHR | HRV   | SpO2  | HR(avg/max)";
    const sep = "-".repeat(header.length);
    const body = rows.map((r) =>
      [
        r.date,
        fmtNum(r.steps).padStart(7),
        (r.distanceM !== null ? (r.distanceM / 1000).toFixed(1) : "-").padStart(8),
        fmtNum(r.totalKcal).padStart(5),
        fmtMins(r.sleepMinutes).padStart(7),
        fmtNum(r.restingHr).padStart(3),
        fmtNum(r.hrvMs, "", 1).padStart(5),
        fmtNum(r.spo2Avg, "%", 1).padStart(5),
        `${fmtNum(r.hrAvg)}/${fmtNum(r.hrMax)}`,
      ].join(" | "),
    );
    return [header, sep, ...body].join("\n");
  }

  if (cmd === "sleep") {
    const dateArg = args[0] && /^\d{4}-\d{2}-\d{2}$/.test(args[0]) ? args[0] : undefined;
    const limit = Math.min(Math.max(Number(flags["days"] ?? 7) || 7, 1), 30);
    const includeStages = Boolean(flags["stages"]) || Boolean(dateArg);
    const sessions = await getSleepSessionsWithStages(env, userId, {
      date: dateArg,
      limit: dateArg ? 4 : limit,
      includeStages: asJson || includeStages,
    });
    if (asJson) return JSON.stringify({ sleepSessions: sessions }, null, 2);
    if (sessions.length === 0) return "No sleep sessions found.";
    return sessions
      .map((s) => {
        const eff =
          s.minutesAsleep && s.minutesInBed
            ? `${Math.round((s.minutesAsleep / s.minutesInBed) * 100)}%`
            : "-";
        const head = `${s.date} | ${fmtTimeClock(s.startTime, s.utcOffsetSec)} -> ${fmtTimeClock(s.endTime, s.utcOffsetSec)} | Asleep ${fmtMins(s.minutesAsleep)} (eff ${eff}) | Deep ${fmtMins(s.deepMinutes)}, REM ${fmtMins(s.remMinutes)}, Light ${fmtMins(s.lightMinutes)}, Awake ${fmtMins(s.awakeMinutes)}`;
        if (!includeStages || s.stages.length === 0) return head;
        const stageLines = s.stages.map(
          (st) =>
            `  ${fmtTimeClock(st.startTime, s.utcOffsetSec)}-${fmtTimeClock(st.endTime, s.utcOffsetSec)}  ${st.stage.padEnd(5)} (${Math.max(1, Math.round((Date.parse(st.endTime) - Date.parse(st.startTime)) / 60000))}m)`,
        );
        return `${head}\n${stageLines.join("\n")}`;
      })
      .join("\n\n");
  }

  if (cmd === "vitals") {
    const days = Math.min(Math.max(Number(flags["days"] ?? 14) || 14, 1), 90);
    const rows = await getDailyMetricsRange(env, userId, { limit: days });
    if (asJson) return JSON.stringify({ vitals: rows }, null, 2);
    if (rows.length === 0) return "No vitals found.";
    const header = "Date        | RHR | HRV(ms) | DeepRMSSD | SpO2(%)     | Resp | SkinTemp(°C)";
    const sep = "-".repeat(header.length);
    const lines = rows.map((r) => {
      const spo2 = r.spo2Avg !== null ? `${r.spo2Avg.toFixed(1)} (${r.spo2Min ?? "-"}-${r.spo2Max ?? "-"})` : "-";
      const temp =
        r.skinTempC !== null
          ? `${r.skinTempC.toFixed(2)}${r.skinTempBaselineC !== null ? ` (${r.skinTempC - r.skinTempBaselineC >= 0 ? "+" : ""}${(r.skinTempC - r.skinTempBaselineC).toFixed(2)})` : ""}`
          : "-";
      return [
        r.date,
        fmtNum(r.restingHr).padStart(3),
        fmtNum(r.hrvMs, "", 1).padStart(7),
        fmtNum(r.hrvDeepRmssd, "", 1).padStart(9),
        spo2.padEnd(11),
        fmtNum(r.respRate, "", 1).padStart(4),
        temp,
      ].join(" | ");
    });
    return [header, sep, ...lines].join("\n");
  }

  if (cmd === "hr") {
    const dateArg = args[0] && /^\d{4}-\d{2}-\d{2}$/.test(args[0]) ? args[0] : undefined;
    if (flags["intraday"] || dateArg) {
      const recent = await getDailyMetricsRange(env, userId, { limit: 1 });
      const date = dateArg ?? recent[0]?.date ?? new Date().toISOString().slice(0, 10);
      const buckets = await getIntradayForDate(env, userId, date);
      if (asJson) return JSON.stringify({ date, buckets }, null, 2);
      if (buckets.length === 0) return `No 15-min intraday buckets cached for ${date}.`;
      return [
        `# Intraday Heart Rate & Steps (${date}, 15-min buckets)`,
        ...buckets.map((b) => {
          const hh = String(Math.floor(b.minuteOfDay / 60)).padStart(2, "0");
          const mm = String(b.minuteOfDay % 60).padStart(2, "0");
          return `${hh}:${mm}  HR avg ${fmtNum(b.hrAvg).padStart(3)} (min ${fmtNum(b.hrMin).padStart(3)} / max ${fmtNum(b.hrMax).padStart(3)})  steps ${fmtNum(b.steps).padStart(4)}`;
        }),
      ].join("\n");
    }
    const rows = await getDailyMetricsRange(env, userId, { limit: 14 });
    if (asJson) return JSON.stringify({ heartRate: rows }, null, 2);
    return rows
      .map((r) => `${r.date} | avg ${fmtNum(r.hrAvg, " bpm")} | min ${fmtNum(r.hrMin)} | max ${fmtNum(r.hrMax)} | resting ${fmtNum(r.restingHr)}`)
      .join("\n");
  }

  if (cmd === "workouts" || cmd === "workout") {
    const limit = Math.min(Math.max(Number(flags["limit"] ?? flags["days"] ?? 15) || 15, 1), 50);
    const list = await getWorkoutsList(env, userId, { limit });
    if (asJson) return JSON.stringify({ workouts: list }, null, 2);
    if (list.length === 0) return "No workouts recorded.";
    return list
      .map(
        (w) =>
          `${w.date} | ${(w.displayName ?? w.exerciseType).padEnd(16)} | ${fmtMins(w.durationSec ? w.durationSec / 60 : null).padStart(7)} | ${(w.distanceM ? `${(w.distanceM / 1000).toFixed(2)} km` : "-").padStart(8)} | ${fmtNum(w.caloriesKcal, " kcal").padStart(9)} | HR ${fmtNum(w.hrAvg)}/${fmtNum(w.hrMax)}`,
      )
      .join("\n");
  }

  if (cmd === "body") {
    const list = await getBodyMeasurements(env, userId);
    if (asJson) return JSON.stringify({ measurements: list }, null, 2);
    if (list.length === 0) return "No body measurements recorded.";
    const weights = list.filter((b) => b.kind === "weight");
    const heights = list.filter((b) => b.kind === "height");
    const lines: string[] = [];
    if (heights[0]) lines.push(`Height: ${heights[0].value} ${heights[0].unit} (${heights[0].date})`);
    if (weights.length > 0) {
      const delta =
        weights.length > 1
          ? ` (${weights[0]!.value - weights[weights.length - 1]!.value >= 0 ? "+" : ""}${(weights[0]!.value - weights[weights.length - 1]!.value).toFixed(1)} kg since ${weights[weights.length - 1]!.date})`
          : "";
      lines.push(`Weight: latest ${weights[0]!.value} kg${delta}`);
      for (const w of weights.slice(0, 10)) {
        lines.push(`  ${w.date}  ${w.value} ${w.unit}`);
      }
    }
    return lines.join("\n");
  }

  if (cmd === "trends") {
    const metricKey = (args[0] ?? "steps").toLowerCase();
    const days = Math.min(Math.max(Number(flags["days"] ?? 30) || 30, 3), 90);
    const rows = (await getDailyMetricsRange(env, userId, { limit: days })).reverse();
    const pick = (r: DailyMetric): number | null => {
      switch (metricKey) {
        case "steps": return r.steps;
        case "sleep": return r.sleepMinutes;
        case "rhr": return r.restingHr;
        case "hrv": return r.hrvMs;
        case "spo2": return r.spo2Avg;
        case "resp": return r.respRate;
        case "calories":
        case "kcal": return r.totalKcal;
        case "distance": return r.distanceM !== null ? Math.round((r.distanceM / 1000) * 100) / 100 : null;
        case "azm": return (r.fatBurnMin ?? 0) + (r.cardioMin ?? 0) + (r.peakMin ?? 0);
        case "hr": return r.hrAvg;
        default: return null;
      }
    };
    const pts = rows
      .map((r) => ({ date: r.date, value: pick(r) }))
      .filter((p): p is { date: string; value: number } => p.value !== null);
    if (pts.length === 0) {
      return `No data for metric '${metricKey}'. Valid metrics: steps, sleep, rhr, hrv, spo2, resp, calories, distance, azm, hr.`;
    }
    const vals = pts.map((p) => p.value);
    const average = avg(vals)!;
    const minPt = pts.reduce((a, b) => (b.value < a.value ? b : a));
    const maxPt = pts.reduce((a, b) => (b.value > a.value ? b : a));
    if (asJson) {
      return JSON.stringify({ metric: metricKey, days: pts.length, avg: average, min: minPt, max: maxPt, series: pts }, null, 2);
    }
    return [
      `# Trend: ${metricKey} (${pts[0]!.date} .. ${pts[pts.length - 1]!.date}, ${pts.length} days)`,
      `Avg: ${average} | Min: ${minPt.value} (${minPt.date}) | Max: ${maxPt.value} (${maxPt.date})`,
      `Sparkline: ${sparkline(vals)}`,
    ].join("\n");
  }

  if (cmd === "compare") {
    const r1 = parseRange(args[0]);
    const r2 = parseRange(args[1]);
    if (!r1 || !r2) {
      return "Usage: compare <YYYY-MM-DD..YYYY-MM-DD> <YYYY-MM-DD..YYYY-MM-DD>";
    }
    const [a, b] = await Promise.all([
      getDailyMetricsRange(env, userId, { startDate: r1.startDate, endDate: r1.endDate, limit: 90 }),
      getDailyMetricsRange(env, userId, { startDate: r2.startDate, endDate: r2.endDate, limit: 90 }),
    ]);
    const summarize = (list: DailyMetric[]) => ({
      days: list.length,
      steps: avg(list.map((x) => x.steps)),
      sleepMin: avg(list.map((x) => x.sleepMinutes)),
      restingHr: avg(list.map((x) => x.restingHr)),
      hrvMs: avg(list.map((x) => x.hrvMs)),
      totalKcal: avg(list.map((x) => x.totalKcal)),
      spo2Avg: avg(list.map((x) => x.spo2Avg)),
    });
    const sa = summarize(a);
    const sb = summarize(b);
    if (asJson) return JSON.stringify({ rangeA: { range: args[0], ...sa }, rangeB: { range: args[1], ...sb } }, null, 2);
    return [
      `# Compare ${args[0]} (${sa.days}d) vs ${args[1]} (${sb.days}d)`,
      `Steps:      ${fmtNum(sa.steps)}  ->  ${fmtNum(sb.steps)}`,
      `Sleep:      ${fmtMins(sa.sleepMin)}  ->  ${fmtMins(sb.sleepMin)}`,
      `Resting HR: ${fmtNum(sa.restingHr, " bpm", 1)}  ->  ${fmtNum(sb.restingHr, " bpm", 1)}`,
      `HRV:        ${fmtNum(sa.hrvMs, " ms", 1)}  ->  ${fmtNum(sb.hrvMs, " ms", 1)}`,
      `Calories:   ${fmtNum(sa.totalKcal, " kcal")}  ->  ${fmtNum(sb.totalKcal, " kcal")}`,
      `SpO2:       ${fmtNum(sa.spo2Avg, "%", 1)}  ->  ${fmtNum(sb.spo2Avg, "%", 1)}`,
    ].join("\n");
  }

  return `Unknown command '${cmd}'. Run 'help' to see available commands.`;
}

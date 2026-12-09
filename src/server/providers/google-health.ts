import type { PairedDevice } from "../../shared/types.ts";
import { getValidGoogleHealthAccessToken, GoogleGrantRevokedError } from "../auth/google.ts";
import type { AppEnv } from "../env.ts";

const HEALTH_BASE = "https://health.googleapis.com/v4";

type CivilDate = { year?: number; month?: number; day?: number };

function formatCivilDate(d?: CivilDate): string | null {
  if (!d?.year || !d.month || !d.day) return null;
  return `${String(d.year).padStart(4, "0")}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

function parseUtcOffsetSec(offset?: string): number {
  if (!offset) return 0;
  const m = /^(-?\d+)s$/.exec(offset.trim());
  return m?.[1] ? Number(m[1]) : 0;
}

function toCivilDayFromUtc(isoUtc: string, offsetSec: number): { date: string; minuteOfDay: number } {
  const ms = Date.parse(isoUtc) + offsetSec * 1000;
  const dt = new Date(ms);
  const date = dt.toISOString().slice(0, 10);
  const minuteOfDay = dt.getUTCHours() * 60 + dt.getUTCMinutes();
  return { date, minuteOfDay };
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function extIdFromName(name?: string): string {
  if (!name) return crypto.randomUUID();
  const parts = name.split("/");
  return parts[parts.length - 1] || name;
}

async function healthFetch<T>(
  accessToken: string,
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${accessToken}` };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${HEALTH_BASE}/${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (res.status === 401) throw new GoogleGrantRevokedError();
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Google Health API ${res.status} on ${path}: ${text.slice(0, 180)}`);
  }
  return (await res.json()) as T;
}

async function safeHealthFetch<T>(
  accessToken: string,
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T | null> {
  try {
    return await healthFetch<T>(accessToken, path, options);
  } catch (err) {
    if (err instanceof GoogleGrantRevokedError) throw err;
    return null;
  }
}

export async function exportGoogleExerciseTcx(
  env: AppEnv,
  sourceRow: {
    id: string;
    refreshTokenEnc: string | null;
    accessTokenEnc: string | null;
    accessExpiresAt: number | null;
  },
  exerciseId: string,
): Promise<string> {
  const token = await getValidGoogleHealthAccessToken(env, sourceRow);
  const res = await healthFetch<{ tcxData?: string }>(
    token,
    `users/me/dataTypes/exercise/dataPoints/${encodeURIComponent(exerciseId)}:exportExerciseTcx`,
  );
  return res.tcxData ?? "";
}

type DayPatch = {
  steps?: number;
  distanceM?: number;
  totalKcal?: number;
  activeKcal?: number;
  fatBurnMin?: number;
  cardioMin?: number;
  peakMin?: number;
  hrAvg?: number;
  hrMin?: number;
  hrMax?: number;
  restingHr?: number;
  hrvMs?: number;
  hrvDeepRmssd?: number;
  hrvNonRemHr?: number;
  spo2Avg?: number;
  spo2Min?: number;
  spo2Max?: number;
  respRate?: number;
  skinTempC?: number;
  skinTempBaselineC?: number;
  sleepMinutes?: number;
  deepMinutes?: number;
  remMinutes?: number;
  lightMinutes?: number;
  awakeMinutes?: number;
};

export async function syncGoogleHealthSource(
  env: AppEnv,
  userId: string,
  sourceRow: {
    id: string;
    refreshTokenEnc: string | null;
    accessTokenEnc: string | null;
    accessExpiresAt: number | null;
  },
  options: { days?: number; intradayDays?: number } = {},
): Promise<{
  daysSynced: number;
  sleepSynced: number;
  workoutsSynced: number;
  intradayBucketsSynced: number;
}> {
  const days = Math.min(Math.max(options.days ?? 30, 1), 90);
  const intradayDays = Math.min(Math.max(options.intradayDays ?? 7, 1), 14);
  const now = Date.now();
  const token = await getValidGoogleHealthAccessToken(env, sourceRow);

  // 1. Fetch profile, settings (timezone/offset), and paired devices in parallel
  const [profile, settings, devicesRes] = await Promise.all([
    safeHealthFetch<Record<string, unknown>>(token, "users/me/profile"),
    safeHealthFetch<{ timeZone?: string; utcOffset?: string; [k: string]: unknown }>(
      token,
      "users/me/settings",
    ),
    safeHealthFetch<{ pairedDevices?: PairedDevice[] }>(token, "users/me/pairedDevices?pageSize=20"),
  ]);

  const tz = settings?.timeZone || "UTC";
  const utcOffsetSec = parseUtcOffsetSec(settings?.utcOffset);
  const todayLocal = toCivilDayFromUtc(new Date(now).toISOString(), utcOffsetSec).date;
  const startDate = addDays(todayLocal, -(days - 1));
  const endDateExclusive = addDays(todayLocal, 1);

  const dailyRangeBody = {
    range: {
      start: {
        date: {
          year: Number(startDate.slice(0, 4)),
          month: Number(startDate.slice(5, 7)),
          day: Number(startDate.slice(8, 10)),
        },
      },
      end: {
        date: {
          year: Number(endDateExclusive.slice(0, 4)),
          month: Number(endDateExclusive.slice(5, 7)),
          day: Number(endDateExclusive.slice(8, 10)),
        },
      },
    },
    windowSizeDays: 1,
    pageSize: 100,
  };

  // 2. Fetch daily rollups + daily vitals + sessions + body in parallel (keeps subrequest count compact)
  const [
    stepsRollup,
    distRollup,
    calRollup,
    activeCalRollup,
    azmRollup,
    hrRollup,
    rhrList,
    hrvList,
    spo2List,
    respList,
    tempList,
    sleepList,
    exerciseList,
    weightList,
    heightList,
  ] = await Promise.all([
    safeHealthFetch<{ rollupDataPoints?: Array<{ civilStartTime?: { date?: CivilDate }; steps?: { countSum?: string | number } }> }>(
      token,
      "users/me/dataTypes/steps/dataPoints:dailyRollUp",
      { method: "POST", body: dailyRangeBody },
    ),
    safeHealthFetch<{ rollupDataPoints?: Array<{ civilStartTime?: { date?: CivilDate }; distance?: { millimetersSum?: string | number } }> }>(
      token,
      "users/me/dataTypes/distance/dataPoints:dailyRollUp",
      { method: "POST", body: dailyRangeBody },
    ),
    safeHealthFetch<{ rollupDataPoints?: Array<{ civilStartTime?: { date?: CivilDate }; totalCalories?: { kcalSum?: number } }> }>(
      token,
      "users/me/dataTypes/total-calories/dataPoints:dailyRollUp",
      { method: "POST", body: dailyRangeBody },
    ),
    safeHealthFetch<{ rollupDataPoints?: Array<{ civilStartTime?: { date?: CivilDate }; activeEnergyBurned?: { kcalSum?: number } }> }>(
      token,
      "users/me/dataTypes/active-energy-burned/dataPoints:dailyRollUp",
      { method: "POST", body: dailyRangeBody },
    ),
    safeHealthFetch<{
      rollupDataPoints?: Array<{
        civilStartTime?: { date?: CivilDate };
        activeZoneMinutes?: {
          sumInFatBurnHeartZone?: string | number;
          sumInCardioHeartZone?: string | number;
          sumInPeakHeartZone?: string | number;
        };
      }>;
    }>(token, "users/me/dataTypes/active-zone-minutes/dataPoints:dailyRollUp", {
      method: "POST",
      body: dailyRangeBody,
    }),
    safeHealthFetch<{
      rollupDataPoints?: Array<{
        civilStartTime?: { date?: CivilDate };
        heartRate?: { beatsPerMinuteAvg?: number; beatsPerMinuteMin?: number; beatsPerMinuteMax?: number };
      }>;
    }>(token, "users/me/dataTypes/heart-rate/dataPoints:dailyRollUp", {
      method: "POST",
      body: dailyRangeBody,
    }),
    safeHealthFetch<{ dataPoints?: Array<{ dailyRestingHeartRate?: { date?: CivilDate; beatsPerMinute?: string | number } }> }>(
      token,
      `users/me/dataTypes/daily-resting-heart-rate/dataPoints?pageSize=${Math.min(days, 90)}`,
    ),
    safeHealthFetch<{
      dataPoints?: Array<{
        dailyHeartRateVariability?: {
          date?: CivilDate;
          averageHeartRateVariabilityMilliseconds?: number;
          deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds?: number;
          nonRemHeartRateBeatsPerMinute?: string | number;
        };
      }>;
    }>(token, `users/me/dataTypes/daily-heart-rate-variability/dataPoints?pageSize=${Math.min(days, 90)}`),
    safeHealthFetch<{
      dataPoints?: Array<{
        dailyOxygenSaturation?: {
          date?: CivilDate;
          averagePercentage?: number;
          lowerBoundPercentage?: number;
          upperBoundPercentage?: number;
        };
      }>;
    }>(token, `users/me/dataTypes/daily-oxygen-saturation/dataPoints?pageSize=${Math.min(days, 90)}`),
    safeHealthFetch<{ dataPoints?: Array<{ dailyRespiratoryRate?: { date?: CivilDate; breathsPerMinute?: number } }> }>(
      token,
      `users/me/dataTypes/daily-respiratory-rate/dataPoints?pageSize=${Math.min(days, 90)}`,
    ),
    safeHealthFetch<{
      dataPoints?: Array<{
        dailySleepTemperatureDerivations?: {
          date?: CivilDate;
          nightlyTemperatureCelsius?: number;
          baselineTemperatureCelsius?: number;
        };
      }>;
    }>(token, `users/me/dataTypes/daily-sleep-temperature-derivations/dataPoints?pageSize=${Math.min(days, 90)}`),
    safeHealthFetch<{
      dataPoints?: Array<{
        name?: string;
        dataSource?: { device?: { displayName?: string } };
        sleep?: {
          interval?: { startTime?: string; startUtcOffset?: string; endTime?: string; endUtcOffset?: string };
          type?: string;
          stages?: Array<{ startTime?: string; endTime?: string; type?: string }>;
          summary?: {
            minutesAsleep?: string | number;
            minutesAwake?: string | number;
            minutesInSleepPeriod?: string | number;
            stagesSummary?: Array<{ type?: string; minutes?: string | number }>;
          };
        };
      }>;
    }>(token, `users/me/dataTypes/sleep/dataPoints?pageSize=${Math.min(days, 60)}`),
    safeHealthFetch<{
      dataPoints?: Array<{
        name?: string;
        dataSource?: { device?: { displayName?: string } };
        exercise?: {
          interval?: { startTime?: string; startUtcOffset?: string; endTime?: string };
          exerciseType?: string;
          displayName?: string;
          metrics?: {
            calories?: { kcal?: number };
            distance?: { millimeters?: string | number };
            steps?: { count?: string | number };
            heartRate?: { beatsPerMinuteAvg?: number; beatsPerMinuteMax?: number };
          };
          hasGps?: boolean;
          [k: string]: unknown;
        };
      }>;
    }>(token, "users/me/dataTypes/exercise/dataPoints?pageSize=60"),
    safeHealthFetch<{
      dataPoints?: Array<{
        name?: string;
        weight?: { sampleTime?: { physicalTime?: string }; weightGrams?: number };
      }>;
    }>(token, "users/me/dataTypes/weight/dataPoints?pageSize=30"),
    safeHealthFetch<{
      dataPoints?: Array<{
        name?: string;
        height?: { sampleTime?: { physicalTime?: string }; heightMillimeters?: string | number };
      }>;
    }>(token, "users/me/dataTypes/height/dataPoints?pageSize=10"),
  ]);

  // 3. Intraday 15-minute rollups for the last N days (HR + steps + active kcal)
  const intradayEndIso = new Date(now).toISOString();
  const intradayStartIso = new Date(now - intradayDays * 24 * 60 * 60 * 1000).toISOString();
  const intradayBody = {
    range: { startTime: intradayStartIso, endTime: intradayEndIso },
    windowSize: "900s",
    pageSize: 1000,
  };

  const [hrIntraday, stepsIntraday, calIntraday] = await Promise.all([
    safeHealthFetch<{
      rollupDataPoints?: Array<{
        startTime?: string;
        heartRate?: { beatsPerMinuteAvg?: number; beatsPerMinuteMin?: number; beatsPerMinuteMax?: number };
      }>;
    }>(token, "users/me/dataTypes/heart-rate/dataPoints:rollUp", { method: "POST", body: intradayBody }),
    safeHealthFetch<{
      rollupDataPoints?: Array<{ startTime?: string; steps?: { countSum?: string | number } }>;
    }>(token, "users/me/dataTypes/steps/dataPoints:rollUp", { method: "POST", body: intradayBody }),
    safeHealthFetch<{
      rollupDataPoints?: Array<{ startTime?: string; activeEnergyBurned?: { kcalSum?: number } }>;
    }>(token, "users/me/dataTypes/active-energy-burned/dataPoints:rollUp", {
      method: "POST",
      body: intradayBody,
    }),
  ]);

  // Merge all daily metrics into a map by YYYY-MM-DD
  const dayMap = new Map<string, DayPatch>();
  const touchDay = (date: string | null): DayPatch | null => {
    if (!date) return null;
    let patch = dayMap.get(date);
    if (!patch) {
      patch = {};
      dayMap.set(date, patch);
    }
    return patch;
  };

  for (const pt of stepsRollup?.rollupDataPoints ?? []) {
    const p = touchDay(formatCivilDate(pt.civilStartTime?.date));
    const v = num(pt.steps?.countSum);
    if (p && v !== null) p.steps = Math.round(v);
  }
  for (const pt of distRollup?.rollupDataPoints ?? []) {
    const p = touchDay(formatCivilDate(pt.civilStartTime?.date));
    const v = num(pt.distance?.millimetersSum);
    if (p && v !== null) p.distanceM = Math.round(v) / 1000;
  }
  for (const pt of calRollup?.rollupDataPoints ?? []) {
    const p = touchDay(formatCivilDate(pt.civilStartTime?.date));
    const v = num(pt.totalCalories?.kcalSum);
    if (p && v !== null) p.totalKcal = Math.round(v * 10) / 10;
  }
  for (const pt of activeCalRollup?.rollupDataPoints ?? []) {
    const p = touchDay(formatCivilDate(pt.civilStartTime?.date));
    const v = num(pt.activeEnergyBurned?.kcalSum);
    if (p && v !== null) p.activeKcal = Math.round(v * 10) / 10;
  }
  for (const pt of azmRollup?.rollupDataPoints ?? []) {
    const p = touchDay(formatCivilDate(pt.civilStartTime?.date));
    if (!p || !pt.activeZoneMinutes) continue;
    const fb = num(pt.activeZoneMinutes.sumInFatBurnHeartZone);
    const cd = num(pt.activeZoneMinutes.sumInCardioHeartZone);
    const pk = num(pt.activeZoneMinutes.sumInPeakHeartZone);
    if (fb !== null) p.fatBurnMin = Math.round(fb);
    if (cd !== null) p.cardioMin = Math.round(cd);
    if (pk !== null) p.peakMin = Math.round(pk);
  }
  for (const pt of hrRollup?.rollupDataPoints ?? []) {
    const p = touchDay(formatCivilDate(pt.civilStartTime?.date));
    if (!p || !pt.heartRate) continue;
    const avg = num(pt.heartRate.beatsPerMinuteAvg);
    const min = num(pt.heartRate.beatsPerMinuteMin);
    const max = num(pt.heartRate.beatsPerMinuteMax);
    if (avg !== null) p.hrAvg = Math.round(avg * 10) / 10;
    if (min !== null) p.hrMin = Math.round(min);
    if (max !== null) p.hrMax = Math.round(max);
  }
  for (const pt of rhrList?.dataPoints ?? []) {
    const d = pt.dailyRestingHeartRate;
    const p = touchDay(formatCivilDate(d?.date));
    const v = num(d?.beatsPerMinute);
    if (p && v !== null) p.restingHr = Math.round(v);
  }
  for (const pt of hrvList?.dataPoints ?? []) {
    const d = pt.dailyHeartRateVariability;
    const p = touchDay(formatCivilDate(d?.date));
    if (!p || !d) continue;
    const avg = num(d.averageHeartRateVariabilityMilliseconds);
    const deep = num(d.deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds);
    const nonRem = num(d.nonRemHeartRateBeatsPerMinute);
    if (avg !== null) p.hrvMs = Math.round(avg * 10) / 10;
    if (deep !== null) p.hrvDeepRmssd = Math.round(deep * 10) / 10;
    if (nonRem !== null) p.hrvNonRemHr = Math.round(nonRem);
  }
  for (const pt of spo2List?.dataPoints ?? []) {
    const d = pt.dailyOxygenSaturation;
    const p = touchDay(formatCivilDate(d?.date));
    if (!p || !d) continue;
    const avg = num(d.averagePercentage);
    const min = num(d.lowerBoundPercentage);
    const max = num(d.upperBoundPercentage);
    if (avg !== null) p.spo2Avg = Math.round(avg * 10) / 10;
    if (min !== null) p.spo2Min = Math.round(min * 10) / 10;
    if (max !== null) p.spo2Max = Math.round(max * 10) / 10;
  }
  for (const pt of respList?.dataPoints ?? []) {
    const d = pt.dailyRespiratoryRate;
    const p = touchDay(formatCivilDate(d?.date));
    const v = num(d?.breathsPerMinute);
    if (p && v !== null) p.respRate = Math.round(v * 10) / 10;
  }
  for (const pt of tempList?.dataPoints ?? []) {
    const d = pt.dailySleepTemperatureDerivations;
    const p = touchDay(formatCivilDate(d?.date));
    if (!p || !d) continue;
    const n = num(d.nightlyTemperatureCelsius);
    const b = num(d.baselineTemperatureCelsius);
    if (n !== null) p.skinTempC = Math.round(n * 100) / 100;
    if (b !== null) p.skinTempBaselineC = Math.round(b * 100) / 100;
  }

  // Process sleep sessions & roll stage totals into daily_metrics
  const sleepStatements: D1PreparedStatement[] = [];
  let sleepSynced = 0;
  for (const pt of sleepList?.dataPoints ?? []) {
    const s = pt.sleep;
    const startTime = s?.interval?.startTime;
    const endTime = s?.interval?.endTime;
    if (!s || !startTime || !endTime) continue;

    const extId = extIdFromName(pt.name);
    const sessionId = `gh:${userId}:${extId}`;
    const offsetSec = parseUtcOffsetSec(s.interval?.endUtcOffset ?? s.interval?.startUtcOffset) || utcOffsetSec;
    const wakeDay = toCivilDayFromUtc(endTime, offsetSec).date;

    const stageMap = new Map<string, number>();
    for (const st of s.summary?.stagesSummary ?? []) {
      const mins = num(st.minutes);
      if (st.type && mins !== null) stageMap.set(st.type.toUpperCase(), Math.round(mins));
    }
    const minsAsleep = num(s.summary?.minutesAsleep);
    const minsAwake = num(s.summary?.minutesAwake);
    const minsInBed = num(s.summary?.minutesInSleepPeriod);
    const deepMin = stageMap.get("DEEP") ?? null;
    const remMin = stageMap.get("REM") ?? null;
    const lightMin = stageMap.get("LIGHT") ?? null;
    const awakeMin = stageMap.get("AWAKE") ?? (minsAwake !== null ? Math.round(minsAwake) : null);

    // Roll main sleep totals into daily_metrics for wakeDay
    const dayPatch = touchDay(wakeDay);
    if (dayPatch && minsAsleep !== null) {
      if ((dayPatch.sleepMinutes ?? 0) < minsAsleep) {
        dayPatch.sleepMinutes = Math.round(minsAsleep);
        if (deepMin !== null) dayPatch.deepMinutes = deepMin;
        if (remMin !== null) dayPatch.remMinutes = remMin;
        if (lightMin !== null) dayPatch.lightMinutes = lightMin;
        if (awakeMin !== null) dayPatch.awakeMinutes = awakeMin;
      }
    }

    sleepStatements.push(
      env.DB.prepare(
        `INSERT INTO sleep_sessions (
          id, user_id, source, external_id, date, start_time, end_time, utc_offset_sec,
          sleep_type, minutes_asleep, minutes_awake, minutes_in_bed,
          deep_minutes, rem_minutes, light_minutes, awake_minutes, device_name, updated_at
        ) VALUES (?, ?, 'google_health', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, source, external_id) DO UPDATE SET
          date = excluded.date,
          start_time = excluded.start_time,
          end_time = excluded.end_time,
          utc_offset_sec = excluded.utc_offset_sec,
          sleep_type = excluded.sleep_type,
          minutes_asleep = excluded.minutes_asleep,
          minutes_awake = excluded.minutes_awake,
          minutes_in_bed = excluded.minutes_in_bed,
          deep_minutes = excluded.deep_minutes,
          rem_minutes = excluded.rem_minutes,
          light_minutes = excluded.light_minutes,
          awake_minutes = excluded.awake_minutes,
          device_name = excluded.device_name,
          updated_at = excluded.updated_at`,
      ).bind(
        sessionId,
        userId,
        extId,
        wakeDay,
        startTime,
        endTime,
        offsetSec,
        s.type ?? null,
        minsAsleep !== null ? Math.round(minsAsleep) : null,
        minsAwake !== null ? Math.round(minsAwake) : null,
        minsInBed !== null ? Math.round(minsInBed) : null,
        deepMin,
        remMin,
        lightMin,
        awakeMin,
        pt.dataSource?.device?.displayName ?? null,
        now,
      ),
    );

    if (s.stages && s.stages.length > 0) {
      sleepStatements.push(env.DB.prepare("DELETE FROM sleep_stages WHERE session_id = ?").bind(sessionId));
      for (const stage of s.stages) {
        if (!stage.startTime || !stage.endTime || !stage.type) continue;
        sleepStatements.push(
          env.DB.prepare(
            "INSERT INTO sleep_stages (session_id, user_id, start_time, end_time, stage) VALUES (?, ?, ?, ?, ?)",
          ).bind(sessionId, userId, stage.startTime, stage.endTime, stage.type.toUpperCase()),
        );
      }
    }
    sleepSynced++;
  }

  // Upsert user metadata & data_source device info
  const metaStatements: D1PreparedStatement[] = [
    env.DB.prepare(
      "UPDATE users SET timezone = ?, units_json = COALESCE(?, units_json), profile_json = COALESCE(?, profile_json), updated_at = ? WHERE id = ?",
    ).bind(
      tz,
      settings ? JSON.stringify(settings) : null,
      profile ? JSON.stringify(profile) : null,
      now,
      userId,
    ),
    env.DB.prepare(
      "UPDATE data_sources SET devices_json = COALESCE(?, devices_json), last_sync_at = ?, last_sync_status = 'ok', last_sync_error = NULL, updated_at = ? WHERE id = ?",
    ).bind(
      devicesRes?.pairedDevices ? JSON.stringify(devicesRes.pairedDevices) : null,
      now,
      now,
      sourceRow.id,
    ),
  ];

  // Daily metrics upserts
  const dailyStatements: D1PreparedStatement[] = [];
  for (const [date, p] of dayMap) {
    dailyStatements.push(
      env.DB.prepare(
        `INSERT INTO daily_metrics (
          user_id, date, source, steps, distance_m, total_kcal, active_kcal,
          fat_burn_min, cardio_min, peak_min, hr_avg, hr_min, hr_max, resting_hr,
          hrv_ms, hrv_deep_rmssd, hrv_non_rem_hr, spo2_avg, spo2_min, spo2_max,
          resp_rate, skin_temp_c, skin_temp_baseline_c,
          sleep_minutes, deep_minutes, rem_minutes, light_minutes, awake_minutes, updated_at
        ) VALUES (?, ?, 'google_health', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, date) DO UPDATE SET
          steps = COALESCE(excluded.steps, daily_metrics.steps),
          distance_m = COALESCE(excluded.distance_m, daily_metrics.distance_m),
          total_kcal = COALESCE(excluded.total_kcal, daily_metrics.total_kcal),
          active_kcal = COALESCE(excluded.active_kcal, daily_metrics.active_kcal),
          fat_burn_min = COALESCE(excluded.fat_burn_min, daily_metrics.fat_burn_min),
          cardio_min = COALESCE(excluded.cardio_min, daily_metrics.cardio_min),
          peak_min = COALESCE(excluded.peak_min, daily_metrics.peak_min),
          hr_avg = COALESCE(excluded.hr_avg, daily_metrics.hr_avg),
          hr_min = COALESCE(excluded.hr_min, daily_metrics.hr_min),
          hr_max = COALESCE(excluded.hr_max, daily_metrics.hr_max),
          resting_hr = COALESCE(excluded.resting_hr, daily_metrics.resting_hr),
          hrv_ms = COALESCE(excluded.hrv_ms, daily_metrics.hrv_ms),
          hrv_deep_rmssd = COALESCE(excluded.hrv_deep_rmssd, daily_metrics.hrv_deep_rmssd),
          hrv_non_rem_hr = COALESCE(excluded.hrv_non_rem_hr, daily_metrics.hrv_non_rem_hr),
          spo2_avg = COALESCE(excluded.spo2_avg, daily_metrics.spo2_avg),
          spo2_min = COALESCE(excluded.spo2_min, daily_metrics.spo2_min),
          spo2_max = COALESCE(excluded.spo2_max, daily_metrics.spo2_max),
          resp_rate = COALESCE(excluded.resp_rate, daily_metrics.resp_rate),
          skin_temp_c = COALESCE(excluded.skin_temp_c, daily_metrics.skin_temp_c),
          skin_temp_baseline_c = COALESCE(excluded.skin_temp_baseline_c, daily_metrics.skin_temp_baseline_c),
          sleep_minutes = COALESCE(excluded.sleep_minutes, daily_metrics.sleep_minutes),
          deep_minutes = COALESCE(excluded.deep_minutes, daily_metrics.deep_minutes),
          rem_minutes = COALESCE(excluded.rem_minutes, daily_metrics.rem_minutes),
          light_minutes = COALESCE(excluded.light_minutes, daily_metrics.light_minutes),
          awake_minutes = COALESCE(excluded.awake_minutes, daily_metrics.awake_minutes),
          updated_at = excluded.updated_at`,
      ).bind(
        userId,
        date,
        p.steps ?? null,
        p.distanceM ?? null,
        p.totalKcal ?? null,
        p.activeKcal ?? null,
        p.fatBurnMin ?? null,
        p.cardioMin ?? null,
        p.peakMin ?? null,
        p.hrAvg ?? null,
        p.hrMin ?? null,
        p.hrMax ?? null,
        p.restingHr ?? null,
        p.hrvMs ?? null,
        p.hrvDeepRmssd ?? null,
        p.hrvNonRemHr ?? null,
        p.spo2Avg ?? null,
        p.spo2Min ?? null,
        p.spo2Max ?? null,
        p.respRate ?? null,
        p.skinTempC ?? null,
        p.skinTempBaselineC ?? null,
        p.sleepMinutes ?? null,
        p.deepMinutes ?? null,
        p.remMinutes ?? null,
        p.lightMinutes ?? null,
        p.awakeMinutes ?? null,
        now,
      ),
    );
  }

  // Workouts upserts
  const workoutStatements: D1PreparedStatement[] = [];
  let workoutsSynced = 0;
  for (const pt of exerciseList?.dataPoints ?? []) {
    const ex = pt.exercise;
    const startTime = ex?.interval?.startTime;
    const endTime = ex?.interval?.endTime;
    if (!ex || !startTime || !endTime) continue;

    const extId = extIdFromName(pt.name);
    const id = `gh:${userId}:${extId}`;
    const offsetSec = parseUtcOffsetSec(ex.interval?.startUtcOffset) || utcOffsetSec;
    const day = toCivilDayFromUtc(startTime, offsetSec).date;
    const durationSec = Math.max(0, Math.round((Date.parse(endTime) - Date.parse(startTime)) / 1000));
    const distMm = num(ex.metrics?.distance?.millimeters);

    workoutStatements.push(
      env.DB.prepare(
        `INSERT INTO workouts (
          id, user_id, source, external_id, date, start_time, end_time, duration_sec,
          exercise_type, display_name, calories_kcal, distance_m, steps,
          hr_avg, hr_max, has_gps, device_name, raw_json, updated_at
        ) VALUES (?, ?, 'google_health', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, source, external_id) DO UPDATE SET
          date = excluded.date,
          start_time = excluded.start_time,
          end_time = excluded.end_time,
          duration_sec = excluded.duration_sec,
          exercise_type = excluded.exercise_type,
          display_name = excluded.display_name,
          calories_kcal = COALESCE(excluded.calories_kcal, workouts.calories_kcal),
          distance_m = COALESCE(excluded.distance_m, workouts.distance_m),
          steps = COALESCE(excluded.steps, workouts.steps),
          hr_avg = COALESCE(excluded.hr_avg, workouts.hr_avg),
          hr_max = COALESCE(excluded.hr_max, workouts.hr_max),
          has_gps = excluded.has_gps,
          device_name = excluded.device_name,
          raw_json = excluded.raw_json,
          updated_at = excluded.updated_at`,
      ).bind(
        id,
        userId,
        extId,
        day,
        startTime,
        endTime,
        durationSec,
        ex.exerciseType ?? "OTHER",
        ex.displayName ?? null,
        num(ex.metrics?.calories?.kcal),
        distMm !== null ? Math.round(distMm) / 1000 : null,
        num(ex.metrics?.steps?.count),
        num(ex.metrics?.heartRate?.beatsPerMinuteAvg),
        num(ex.metrics?.heartRate?.beatsPerMinuteMax),
        ex.hasGps ? 1 : 0,
        pt.dataSource?.device?.displayName ?? null,
        JSON.stringify(ex),
        now,
      ),
    );
    workoutsSynced++;
  }

  // Body measurements (weight + height)
  const bodyStatements: D1PreparedStatement[] = [];
  for (const pt of weightList?.dataPoints ?? []) {
    const grams = num(pt.weight?.weightGrams);
    const ts = pt.weight?.sampleTime?.physicalTime;
    if (grams === null || !ts) continue;
    const extId = extIdFromName(pt.name);
    const kg = Math.round((grams / 1000) * 100) / 100;
    bodyStatements.push(
      env.DB.prepare(
        `INSERT INTO body_measurements (id, user_id, source, external_id, kind, measured_at, date, value, unit, updated_at)
         VALUES (?, ?, 'google_health', ?, 'weight', ?, ?, ?, 'kg', ?)
         ON CONFLICT(user_id, source, kind, external_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).bind(`gh:${userId}:w:${extId}`, userId, extId, ts, toCivilDayFromUtc(ts, utcOffsetSec).date, kg, now),
    );
  }
  for (const pt of heightList?.dataPoints ?? []) {
    const mm = num(pt.height?.heightMillimeters);
    const ts = pt.height?.sampleTime?.physicalTime;
    if (mm === null || !ts) continue;
    const extId = extIdFromName(pt.name);
    const cm = Math.round((mm / 10) * 10) / 10;
    bodyStatements.push(
      env.DB.prepare(
        `INSERT INTO body_measurements (id, user_id, source, external_id, kind, measured_at, date, value, unit, updated_at)
         VALUES (?, ?, 'google_health', ?, 'height', ?, ?, ?, 'cm', ?)
         ON CONFLICT(user_id, source, kind, external_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).bind(`gh:${userId}:h:${extId}`, userId, extId, ts, toCivilDayFromUtc(ts, utcOffsetSec).date, cm, now),
    );
  }

  // Merge 15-min intraday buckets
  const bucketMap = new Map<
    string,
    { date: string; minuteOfDay: number; hrAvg?: number; hrMin?: number; hrMax?: number; steps?: number; activeKcal?: number }
  >();
  const touchBucket = (startTime?: string) => {
    if (!startTime) return null;
    let b = bucketMap.get(startTime);
    if (!b) {
      const civil = toCivilDayFromUtc(startTime, utcOffsetSec);
      b = { date: civil.date, minuteOfDay: civil.minuteOfDay };
      bucketMap.set(startTime, b);
    }
    return b;
  };
  for (const pt of hrIntraday?.rollupDataPoints ?? []) {
    const b = touchBucket(pt.startTime);
    if (!b || !pt.heartRate) continue;
    const avg = num(pt.heartRate.beatsPerMinuteAvg);
    const min = num(pt.heartRate.beatsPerMinuteMin);
    const max = num(pt.heartRate.beatsPerMinuteMax);
    if (avg !== null) b.hrAvg = Math.round(avg * 10) / 10;
    if (min !== null) b.hrMin = Math.round(min);
    if (max !== null) b.hrMax = Math.round(max);
  }
  for (const pt of stepsIntraday?.rollupDataPoints ?? []) {
    const b = touchBucket(pt.startTime);
    const v = num(pt.steps?.countSum);
    if (b && v !== null) b.steps = Math.round(v);
  }
  for (const pt of calIntraday?.rollupDataPoints ?? []) {
    const b = touchBucket(pt.startTime);
    const v = num(pt.activeEnergyBurned?.kcalSum);
    if (b && v !== null) b.activeKcal = Math.round(v * 10) / 10;
  }

  const intradayStatements: D1PreparedStatement[] = [];
  for (const [bucketTime, b] of bucketMap) {
    intradayStatements.push(
      env.DB.prepare(
        `INSERT INTO intraday_buckets (user_id, date, bucket_time, minute_of_day, hr_avg, hr_min, hr_max, steps, active_kcal)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, bucket_time) DO UPDATE SET
           hr_avg = COALESCE(excluded.hr_avg, intraday_buckets.hr_avg),
           hr_min = COALESCE(excluded.hr_min, intraday_buckets.hr_min),
           hr_max = COALESCE(excluded.hr_max, intraday_buckets.hr_max),
           steps = COALESCE(excluded.steps, intraday_buckets.steps),
           active_kcal = COALESCE(excluded.active_kcal, intraday_buckets.active_kcal)`,
      ).bind(
        userId,
        b.date,
        bucketTime,
        b.minuteOfDay,
        b.hrAvg ?? null,
        b.hrMin ?? null,
        b.hrMax ?? null,
        b.steps ?? null,
        b.activeKcal ?? null,
      ),
    );
  }

  // Execute in safe chunks of 80 statements (well within D1 batch limits)
  const allStatements = [
    ...metaStatements,
    ...dailyStatements,
    ...sleepStatements,
    ...workoutStatements,
    ...bodyStatements,
    ...intradayStatements,
  ];
  for (let i = 0; i < allStatements.length; i += 80) {
    await env.DB.batch(allStatements.slice(i, i + 80));
  }

  return {
    daysSynced: dayMap.size,
    sleepSynced,
    workoutsSynced,
    intradayBucketsSynced: bucketMap.size,
  };
}

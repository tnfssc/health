import { and, desc, eq, gte, lte } from "drizzle-orm";
import type {
  BodyMeasurement,
  ConnectedSource,
  DailyMetric,
  DayDetailResponse,
  IntradayBucket,
  OverviewResponse,
  PairedDevice,
  SleepSession,
  UserProfile,
  Workout,
} from "../../shared/types.ts";
import { GoogleGrantRevokedError } from "../auth/google.ts";
import { getDb } from "../db/index.ts";
import {
  bodyMeasurements,
  dailyMetrics,
  dataSources,
  intradayBuckets,
  sleepSessions,
  sleepStages,
  users,
  workouts,
} from "../db/schema.ts";
import type { AppEnv } from "../env.ts";
import { syncGoogleHealthSource } from "../providers/google-health.ts";

export async function syncUserSources(
  env: AppEnv,
  userId: string,
  options: { days?: number; intradayDays?: number } = {},
) {
  const db = getDb(env.DB);
  const sources = await db
    .select()
    .from(dataSources)
    .where(and(eq(dataSources.userId, userId), eq(dataSources.status, "connected")))
    .all();

  const results: Array<{ provider: string; ok: boolean; detail?: unknown; error?: string }> = [];
  for (const s of sources) {
    if (s.provider !== "google_health") continue;
    try {
      const detail = await syncGoogleHealthSource(env, userId, s, options);
      results.push({ provider: s.provider, ok: true, detail });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sync failed";
      const nextStatus = err instanceof GoogleGrantRevokedError ? "revoked" : s.status;
      await env.DB.prepare(
        "UPDATE data_sources SET status = ?, last_sync_status = 'error', last_sync_error = ?, updated_at = ? WHERE id = ?",
      )
        .bind(nextStatus, message, Date.now(), s.id)
        .run();
      results.push({ provider: s.provider, ok: false, error: message });
    }
  }
  return results;
}

export async function syncAllActiveUsersCron(env: AppEnv): Promise<void> {
  const db = getDb(env.DB);
  const activeSources = await db
    .select()
    .from(dataSources)
    .where(and(eq(dataSources.provider, "google_health"), eq(dataSources.status, "connected")))
    .all();

  for (const s of activeSources) {
    // Incremental sync: 7 days daily + 3 days intraday keeps cron super fast and light on quota
    await syncUserSources(env, s.userId, { days: 7, intradayDays: 3 }).catch(() => {});
  }
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getUserProfile(env: AppEnv, userId: string): Promise<UserProfile | null> {
  const db = getDb(env.DB);
  const u = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!u || u.status !== "active") return null;
  const profile = parseJson<{
    age?: number;
    membershipStartDate?: { year?: number; month?: number; day?: number };
  }>(u.profileJson, {});
  const ms = profile.membershipStartDate;
  const membershipStartDate =
    ms?.year && ms.month && ms.day
      ? `${ms.year}-${String(ms.month).padStart(2, "0")}-${String(ms.day).padStart(2, "0")}`
      : undefined;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    avatarUrl: u.avatarUrl,
    role: u.role,
    timezone: u.timezone,
    age: profile.age,
    membershipStartDate,
  };
}

export async function getConnectedSources(env: AppEnv, userId: string): Promise<ConnectedSource[]> {
  const db = getDb(env.DB);
  const rows = await db.select().from(dataSources).where(eq(dataSources.userId, userId)).all();
  return rows.map((r) => ({
    id: r.id,
    provider: r.provider,
    status: r.status,
    devices: parseJson<PairedDevice[]>(r.devicesJson, []),
    lastSyncAt: r.lastSyncAt,
    lastSyncStatus: r.lastSyncStatus,
    lastSyncError: r.lastSyncError,
    hasIngestToken: Boolean(r.ingestTokenHash),
  }));
}

export async function getDailyMetricsRange(
  env: AppEnv,
  userId: string,
  opts: { startDate?: string; endDate?: string; limit?: number } = {},
): Promise<DailyMetric[]> {
  const db = getDb(env.DB);
  const conds = [eq(dailyMetrics.userId, userId)];
  if (opts.startDate) conds.push(gte(dailyMetrics.date, opts.startDate));
  if (opts.endDate) conds.push(lte(dailyMetrics.date, opts.endDate));
  const rows = await db
    .select()
    .from(dailyMetrics)
    .where(and(...conds))
    .orderBy(desc(dailyMetrics.date))
    .limit(opts.limit ?? 90)
    .all();

  return rows.map((r) => ({
    date: r.date,
    source: r.source,
    steps: r.steps,
    distanceM: r.distanceM,
    totalKcal: r.totalKcal,
    activeKcal: r.activeKcal,
    fatBurnMin: r.fatBurnMin,
    cardioMin: r.cardioMin,
    peakMin: r.peakMin,
    hrAvg: r.hrAvg,
    hrMin: r.hrMin,
    hrMax: r.hrMax,
    restingHr: r.restingHr,
    hrvMs: r.hrvMs,
    hrvDeepRmssd: r.hrvDeepRmssd,
    hrvNonRemHr: r.hrvNonRemHr,
    spo2Avg: r.spo2Avg,
    spo2Min: r.spo2Min,
    spo2Max: r.spo2Max,
    respRate: r.respRate,
    skinTempC: r.skinTempC,
    skinTempBaselineC: r.skinTempBaselineC,
    sleepMinutes: r.sleepMinutes,
    deepMinutes: r.deepMinutes,
    remMinutes: r.remMinutes,
    lightMinutes: r.lightMinutes,
    awakeMinutes: r.awakeMinutes,
  }));
}

export async function getSleepSessionsWithStages(
  env: AppEnv,
  userId: string,
  opts: { date?: string; limit?: number } = {},
): Promise<SleepSession[]> {
  const db = getDb(env.DB);
  const conds = [eq(sleepSessions.userId, userId)];
  if (opts.date) conds.push(eq(sleepSessions.date, opts.date));
  const rows = await db
    .select()
    .from(sleepSessions)
    .where(and(...conds))
    .orderBy(desc(sleepSessions.startTime))
    .limit(opts.limit ?? 14)
    .all();

  const out: SleepSession[] = [];
  for (const r of rows) {
    const stages = await db
      .select()
      .from(sleepStages)
      .where(eq(sleepStages.sessionId, r.id))
      .all();
    stages.sort((a, b) => a.startTime.localeCompare(b.startTime));
    out.push({
      id: r.id,
      date: r.date,
      startTime: r.startTime,
      endTime: r.endTime,
      utcOffsetSec: r.utcOffsetSec,
      sleepType: r.sleepType,
      minutesAsleep: r.minutesAsleep,
      minutesAwake: r.minutesAwake,
      minutesInBed: r.minutesInBed,
      deepMinutes: r.deepMinutes,
      remMinutes: r.remMinutes,
      lightMinutes: r.lightMinutes,
      awakeMinutes: r.awakeMinutes,
      deviceName: r.deviceName,
      stages: stages.map((st) => ({
        startTime: st.startTime,
        endTime: st.endTime,
        stage: st.stage,
      })),
    });
  }
  return out;
}

export async function getIntradayForDate(
  env: AppEnv,
  userId: string,
  date: string,
): Promise<IntradayBucket[]> {
  const db = getDb(env.DB);
  const rows = await db
    .select()
    .from(intradayBuckets)
    .where(and(eq(intradayBuckets.userId, userId), eq(intradayBuckets.date, date)))
    .all();
  rows.sort((a, b) => a.minuteOfDay - b.minuteOfDay);
  return rows.map((r) => ({
    date: r.date,
    bucketTime: r.bucketTime,
    minuteOfDay: r.minuteOfDay,
    hrAvg: r.hrAvg,
    hrMin: r.hrMin,
    hrMax: r.hrMax,
    steps: r.steps,
    activeKcal: r.activeKcal,
  }));
}

export async function getWorkoutsList(
  env: AppEnv,
  userId: string,
  opts: { date?: string; limit?: number } = {},
): Promise<Workout[]> {
  const db = getDb(env.DB);
  const conds = [eq(workouts.userId, userId)];
  if (opts.date) conds.push(eq(workouts.date, opts.date));
  const rows = await db
    .select()
    .from(workouts)
    .where(and(...conds))
    .orderBy(desc(workouts.startTime))
    .limit(opts.limit ?? 50)
    .all();

  return rows.map((r) => ({
    id: r.id,
    externalId: r.externalId,
    date: r.date,
    startTime: r.startTime,
    endTime: r.endTime,
    durationSec: r.durationSec,
    exerciseType: r.exerciseType,
    displayName: r.displayName,
    caloriesKcal: r.caloriesKcal,
    distanceM: r.distanceM,
    steps: r.steps,
    hrAvg: r.hrAvg,
    hrMax: r.hrMax,
    hasGps: r.hasGps === 1,
    deviceName: r.deviceName,
  }));
}

export async function getBodyMeasurements(env: AppEnv, userId: string): Promise<BodyMeasurement[]> {
  const db = getDb(env.DB);
  const rows = await db
    .select()
    .from(bodyMeasurements)
    .where(eq(bodyMeasurements.userId, userId))
    .orderBy(desc(bodyMeasurements.measuredAt))
    .limit(60)
    .all();
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    measuredAt: r.measuredAt,
    date: r.date,
    value: r.value,
    unit: r.unit,
  }));
}

function avgNums(vals: Array<number | null | undefined>): number | null {
  const valid = vals.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
}

function shiftIsoDate(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + delta)).toISOString().slice(0, 10);
}

export async function getDayDetail(
  env: AppEnv,
  userId: string,
  requestedDate?: string,
): Promise<DayDetailResponse> {
  const recent = await getDailyMetricsRange(env, userId, { limit: 60 });
  const availableDates = recent.map((r) => r.date);
  const date = requestedDate || availableDates[0] || new Date().toISOString().slice(0, 10);
  const metric = recent.find((r) => r.date === date) ?? null;

  const baselinePool = recent.slice(0, 30);
  const [sleepList, intraday, dayWorkouts] = await Promise.all([
    getSleepSessionsWithStages(env, userId, { date, limit: 4 }),
    getIntradayForDate(env, userId, date),
    getWorkoutsList(env, userId, { date, limit: 20 }),
  ]);

  return {
    date,
    prevDate: shiftIsoDate(date, -1),
    nextDate: shiftIsoDate(date, 1),
    metric,
    baselines: {
      restingHr30d: avgNums(baselinePool.map((d) => d.restingHr)),
      hrv30d: avgNums(baselinePool.map((d) => d.hrvMs)),
      steps30d: avgNums(baselinePool.map((d) => d.steps)),
      sleep30d: avgNums(baselinePool.map((d) => d.sleepMinutes)),
      spo230d: avgNums(baselinePool.map((d) => d.spo2Avg)),
      respRate30d: avgNums(baselinePool.map((d) => d.respRate)),
    },
    sleepSessions: sleepList,
    intraday,
    workouts: dayWorkouts,
    availableDates,
  };
}

export async function getOverview(env: AppEnv, userId: string): Promise<OverviewResponse | null> {
  const user = await getUserProfile(env, userId);
  if (!user) return null;
  const [sources, recentDays, recentSleep, recentWorkouts, body] = await Promise.all([
    getConnectedSources(env, userId),
    getDailyMetricsRange(env, userId, { limit: 14 }),
    getSleepSessionsWithStages(env, userId, { limit: 1 }),
    getWorkoutsList(env, userId, { limit: 6 }),
    getBodyMeasurements(env, userId),
  ]);

  const counts = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) as c FROM daily_metrics WHERE user_id = ?").bind(userId),
    env.DB.prepare("SELECT COUNT(*) as c FROM workouts WHERE user_id = ?").bind(userId),
    env.DB.prepare("SELECT COUNT(*) as c FROM sleep_sessions WHERE user_id = ?").bind(userId),
  ]);

  const getCount = (idx: number) =>
    Number(((counts[idx]?.results?.[0] as { c?: number } | undefined)?.c) ?? 0);

  return {
    user,
    sources,
    latestDate: recentDays[0]?.date ?? null,
    today: recentDays[0] ?? null,
    recentDays: [...recentDays].reverse(),
    latestSleep: recentSleep[0] ?? null,
    recentWorkouts,
    latestBody: {
      weightKg: body.find((b) => b.kind === "weight") ?? null,
      heightCm: body.find((b) => b.kind === "height") ?? null,
    },
    totals: {
      daysTracked: getCount(0),
      workoutsTracked: getCount(1),
      sleepNights: getCount(2),
    },
  };
}

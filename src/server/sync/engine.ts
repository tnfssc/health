import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import type {
  BodyMeasurement,
  ConnectedSource,
  DailyMetric,
  DayDetailResponse,
  IntradayBucket,
  LeaderboardEntry,
  LeaderboardResponse,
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
import { dedupeIntradayBuckets } from "./diff.ts";

async function syncSingleGoogleSource(
  env: AppEnv,
  s: typeof dataSources.$inferSelect,
  options: { days?: number; intradayDays?: number },
): Promise<{ provider: string; ok: boolean; detail?: unknown; error?: string }> {
  try {
    const detail = await syncGoogleHealthSource(env, s.userId, s, options);
    return { provider: s.provider, ok: true, detail };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed";
    const nextStatus = err instanceof GoogleGrantRevokedError ? "revoked" : s.status;
    await env.DB.prepare(
      "UPDATE data_sources SET status = ?, last_sync_status = 'error', last_sync_error = ?, updated_at = ? WHERE id = ?",
    )
      .bind(nextStatus, message, Date.now(), s.id)
      .run();
    return { provider: s.provider, ok: false, error: message };
  }
}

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
    results.push(await syncSingleGoogleSource(env, s, options));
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
    // Incremental sync: 7 days daily + 2 days intraday with diff-before-write keeps D1 writes minimal
    await syncSingleGoogleSource(env, s, { days: 7, intradayDays: 2 }).catch(() => {});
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

export function toUserProfile(u: typeof users.$inferSelect): UserProfile {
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
    leaderboardVisible: u.leaderboardVisible !== 0,
    age: profile.age,
    membershipStartDate,
  };
}

export async function getUserProfile(env: AppEnv, userId: string): Promise<UserProfile | null> {
  const db = getDb(env.DB);
  const u = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!u || u.status !== "active") return null;
  return toUserProfile(u);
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
  opts: { date?: string; limit?: number; includeStages?: boolean } = {},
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

  const stagesBySession = new Map<string, Array<{ startTime: string; endTime: string; stage: string }>>();
  if (opts.includeStages !== false && rows.length > 0) {
    const ids = rows.map((r) => r.id);
    const allStages = await db
      .select()
      .from(sleepStages)
      .where(inArray(sleepStages.sessionId, ids))
      .all();
    for (const st of allStages) {
      const list = stagesBySession.get(st.sessionId) ?? [];
      list.push({ startTime: st.startTime, endTime: st.endTime, stage: st.stage });
      stagesBySession.set(st.sessionId, list);
    }
    for (const list of stagesBySession.values()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
  }

  return rows.map((r) => ({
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
    stages: stagesBySession.get(r.id) ?? [],
  }));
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
  return dedupeIntradayBuckets(
    rows.map((r) => ({
      date: r.date,
      bucketTime: r.bucketTime,
      minuteOfDay: r.minuteOfDay,
      hrAvg: r.hrAvg,
      hrMin: r.hrMin,
      hrMax: r.hrMax,
      steps: r.steps,
      activeKcal: r.activeKcal,
    })),
  );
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

async function getLatestBodyByKind(
  env: AppEnv,
  userId: string,
  kind: "weight" | "height",
): Promise<BodyMeasurement | null> {
  const db = getDb(env.DB);
  const r = await db
    .select()
    .from(bodyMeasurements)
    .where(and(eq(bodyMeasurements.userId, userId), eq(bodyMeasurements.kind, kind)))
    .orderBy(desc(bodyMeasurements.measuredAt))
    .limit(1)
    .get();
  if (!r) return null;
  return {
    id: r.id,
    kind: r.kind,
    measuredAt: r.measuredAt,
    date: r.date,
    value: r.value,
    unit: r.unit,
  };
}

export async function getOverview(
  env: AppEnv,
  userId: string,
  preloadedUser?: UserProfile,
): Promise<OverviewResponse | null> {
  const user = preloadedUser ?? (await getUserProfile(env, userId));
  if (!user) return null;
  const [sources, recentDays, recentSleep, recentWorkouts, weightKg, heightCm, counts] =
    await Promise.all([
      getConnectedSources(env, userId),
      getDailyMetricsRange(env, userId, { limit: 14 }),
      getSleepSessionsWithStages(env, userId, { limit: 1 }),
      getWorkoutsList(env, userId, { limit: 6 }),
      getLatestBodyByKind(env, userId, "weight"),
      getLatestBodyByKind(env, userId, "height"),
      env.DB.batch([
        env.DB.prepare("SELECT COUNT(*) as c FROM daily_metrics WHERE user_id = ?").bind(userId),
        env.DB.prepare("SELECT COUNT(*) as c FROM workouts WHERE user_id = ?").bind(userId),
        env.DB.prepare("SELECT COUNT(*) as c FROM sleep_sessions WHERE user_id = ?").bind(userId),
      ]),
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
      weightKg,
      heightCm,
    },
    totals: {
      daysTracked: getCount(0),
      workoutsTracked: getCount(1),
      sleepNights: getCount(2),
    },
  };
}

function formatLeaderboardName(name: string | null, email: string): string {
  const cleaned = (name ?? "").trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/);
    if (parts.length === 1) return parts[0]!;
    return `${parts[0]} ${parts[parts.length - 1]![0]?.toUpperCase() ?? ""}.`;
  }
  const handle = email.split("@")[0]?.replace(/[^a-zA-Z0-9]/g, " ").trim() ?? "Member";
  const first = handle.split(/\s+/)[0] || "Member";
  return first.charAt(0).toUpperCase() + first.slice(1, 16);
}

function shiftUtcIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + deltaDays)).toISOString().slice(0, 10);
}

function computeStreak(activeDatesDesc: string[], todayIso: string): number {
  if (activeDatesDesc.length === 0) return 0;
  const set = new Set(activeDatesDesc);
  const yesterdayIso = shiftUtcIso(todayIso, -1);
  let cursor = set.has(todayIso) ? todayIso : set.has(yesterdayIso) ? yesterdayIso : null;
  if (!cursor) return 0;
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = shiftUtcIso(cursor, -1);
  }
  return streak;
}

export async function getLeaderboard(
  env: AppEnv,
  viewerUserId: string,
  rawDays: number,
): Promise<LeaderboardResponse> {
  const days = rawDays === 1 ? 1 : rawDays === 30 ? 30 : 7;
  const toDate = new Date().toISOString().slice(0, 10);
  const fromDate = shiftUtcIso(toDate, -(days - 1));
  const streakFrom = shiftUtcIso(toDate, -60);

  const db = getDb(env.DB);
  const activeUsers = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      leaderboardVisible: users.leaderboardVisible,
    })
    .from(users)
    .where(eq(users.status, "active"))
    .all();

  const viewer = activeUsers.find((u) => u.id === viewerUserId);
  const myVisible = viewer ? viewer.leaderboardVisible !== 0 : true;
  const participants = activeUsers.filter((u) => u.leaderboardVisible !== 0);

  if (participants.length === 0) {
    return { days, fromDate, toDate, myVisible, totalMembers: activeUsers.length, entries: [] };
  }

  const queryFrom = streakFrom < fromDate ? streakFrom : fromDate;
  const [metricRows, workoutAgg] = await env.DB.batch([
    env.DB.prepare(
      `SELECT user_id, date, steps, sleep_minutes, fat_burn_min, cardio_min, peak_min
       FROM daily_metrics
       WHERE date >= ? AND date <= ?`,
    ).bind(queryFrom, toDate),
    env.DB.prepare(
      `SELECT user_id, COUNT(*) AS workouts_count
       FROM workouts
       WHERE date >= ? AND date <= ?
       GROUP BY user_id`,
    ).bind(fromDate, toDate),
  ]);

  const accum = new Map<
    string,
    { stepsTotal: number; stepsCount: number; sleepSum: number; sleepCount: number; activeMinTotal: number }
  >();
  const datesByUser = new Map<string, string[]>();

  for (const r of (metricRows?.results ?? []) as Array<Record<string, unknown>>) {
    const uid = String(r["user_id"]);
    const d = String(r["date"]);
    const steps = r["steps"] != null ? Number(r["steps"]) : null;
    if (steps !== null && steps > 0) {
      const list = datesByUser.get(uid) ?? [];
      list.push(d);
      datesByUser.set(uid, list);
    }
    if (d >= fromDate && d <= toDate) {
      const a = accum.get(uid) ?? {
        stepsTotal: 0,
        stepsCount: 0,
        sleepSum: 0,
        sleepCount: 0,
        activeMinTotal: 0,
      };
      if (steps !== null && steps > 0) {
        a.stepsTotal += steps;
        a.stepsCount += 1;
      }
      const sleepMin = r["sleep_minutes"] != null ? Number(r["sleep_minutes"]) : null;
      if (sleepMin !== null && sleepMin > 0) {
        a.sleepSum += sleepMin;
        a.sleepCount += 1;
      }
      a.activeMinTotal +=
        Number(r["fat_burn_min"] ?? 0) +
        Number(r["cardio_min"] ?? 0) +
        Number(r["peak_min"] ?? 0);
      accum.set(uid, a);
    }
  }

  const metricsByUser = new Map<
    string,
    { stepsTotal: number; stepsAvg: number | null; sleepAvgMin: number | null; activeMinutesTotal: number; daysActive: number }
  >();
  for (const [uid, a] of accum) {
    metricsByUser.set(uid, {
      stepsTotal: Math.round(a.stepsTotal),
      stepsAvg: a.stepsCount > 0 ? Math.round(a.stepsTotal / a.stepsCount) : null,
      sleepAvgMin: a.sleepCount > 0 ? Math.round(a.sleepSum / a.sleepCount) : null,
      activeMinutesTotal: Math.round(a.activeMinTotal),
      daysActive: a.stepsCount,
    });
  }

  const workoutsByUser = new Map<string, number>();
  for (const r of (workoutAgg?.results ?? []) as Array<Record<string, unknown>>) {
    workoutsByUser.set(String(r["user_id"]), Number(r["workouts_count"] ?? 0));
  }

  const entries: LeaderboardEntry[] = participants.map((u) => {
    const m = metricsByUser.get(u.id);
    return {
      userId: u.id,
      displayName: formatLeaderboardName(u.name, u.email),
      avatarUrl: u.avatarUrl,
      isMe: u.id === viewerUserId,
      stepsTotal: m?.stepsTotal ?? 0,
      stepsAvg: m?.stepsAvg ?? null,
      sleepAvgMin: m?.sleepAvgMin ?? null,
      activeMinutesTotal: m?.activeMinutesTotal ?? 0,
      workoutsCount: workoutsByUser.get(u.id) ?? 0,
      daysActive: m?.daysActive ?? 0,
      streakDays: computeStreak(datesByUser.get(u.id) ?? [], toDate),
    };
  });

  return {
    days,
    fromDate,
    toDate,
    myVisible,
    totalMembers: activeUsers.length,
    entries,
  };
}

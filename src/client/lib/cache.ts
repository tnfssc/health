import type {
  BodyMeasurement,
  DailyMetric,
  DayDetailResponse,
  LeaderboardResponse,
  SleepSession,
  Workout,
} from "../../shared/types.ts";
import { api } from "./api.ts";

/**
 * Tiny client-side read-through cache over `api`. Lets drill-downs and date
 * stepping render real content inside a view transition instead of a skeleton,
 * and keeps revisited days/ranges instant. Cleared after any sync or wipe.
 */
type TrendsPayload = { days: DailyMetric[]; sleepSessions: SleepSession[]; body: BodyMeasurement[] };

const days = new Map<string, DayDetailResponse>();
const dayFlight = new Map<string, Promise<DayDetailResponse>>();
const trends = new Map<number, TrendsPayload>();
const trendsFlight = new Map<number, Promise<TrendsPayload>>();
let workouts: Workout[] | null = null;
let workoutsFlight: Promise<Workout[]> | null = null;
const leaderboards = new Map<number, LeaderboardResponse>();
const leaderboardFlight = new Map<number, Promise<LeaderboardResponse>>();
let generation = 0;

export function peekDay(date: string): DayDetailResponse | undefined {
  return days.get(date);
}

export function loadDay(date: string): Promise<DayDetailResponse> {
  const hit = days.get(date);
  if (hit) return Promise.resolve(hit);
  const pending = dayFlight.get(date);
  if (pending) return pending;
  const gen = generation;
  const p = api
    .day(date)
    .then((res) => {
      if (gen === generation) {
        days.set(date, res);
        days.set(res.date, res);
      }
      return res;
    })
    .finally(() => dayFlight.delete(date));
  dayFlight.set(date, p);
  return p;
}

export function peekTrends(range: number): TrendsPayload | undefined {
  return trends.get(range);
}

export function loadTrends(range: number): Promise<TrendsPayload> {
  const hit = trends.get(range);
  if (hit) return Promise.resolve(hit);
  const pending = trendsFlight.get(range);
  if (pending) return pending;
  const gen = generation;
  const p = api
    .trends(range)
    .then((res) => {
      if (gen === generation) trends.set(range, res);
      return res;
    })
    .finally(() => trendsFlight.delete(range));
  trendsFlight.set(range, p);
  return p;
}

export function peekWorkouts(): Workout[] | null {
  return workouts;
}

export function loadWorkouts(): Promise<Workout[]> {
  if (workouts) return Promise.resolve(workouts);
  if (workoutsFlight) return workoutsFlight;
  const gen = generation;
  workoutsFlight = api
    .workouts()
    .then((res) => {
      if (gen === generation) workouts = res.workouts;
      return res.workouts;
    })
    .finally(() => {
      workoutsFlight = null;
    });
  return workoutsFlight;
}

export function peekLeaderboard(days: number): LeaderboardResponse | undefined {
  return leaderboards.get(days);
}

export function loadLeaderboard(days: number): Promise<LeaderboardResponse> {
  const hit = leaderboards.get(days);
  if (hit) return Promise.resolve(hit);
  const pending = leaderboardFlight.get(days);
  if (pending) return pending;
  const gen = generation;
  const p = api
    .leaderboard(days)
    .then((res) => {
      if (gen === generation) leaderboards.set(days, res);
      return res;
    })
    .finally(() => leaderboardFlight.delete(days));
  leaderboardFlight.set(days, p);
  return p;
}

export function invalidateLeaderboard(): void {
  leaderboards.clear();
  leaderboardFlight.clear();
}

export function invalidateAll(): void {
  generation += 1;
  days.clear();
  dayFlight.clear();
  trends.clear();
  trendsFlight.clear();
  workouts = null;
  workoutsFlight = null;
  leaderboards.clear();
  leaderboardFlight.clear();
}

/** Resolve with `p` if it settles within `ms`, otherwise resolve undefined. Never rejects. */
export function within<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([
    p.catch(() => undefined),
    new Promise<undefined>((r) => setTimeout(() => r(undefined), ms)),
  ]);
}

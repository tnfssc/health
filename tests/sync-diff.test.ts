import { describe, expect, it } from "vitest";
import {
  dedupeIntradayBuckets,
  hasBodyMeasurementChanged,
  hasDailyMetricChanged,
  hasIntradayBucketChanged,
  hasSleepSessionChanged,
  hasUserMetaChanged,
  hasWorkoutChanged,
  haveSleepStagesChanged,
  isCanonicalBucketTime,
  normalizeBucketTime,
  snapIntradayWindow,
} from "../src/server/sync/diff.ts";

describe("intraday canonical 15-minute alignment", () => {
  it("snaps arbitrary sync timestamps to identical 15-minute UTC boundaries", () => {
    const t1 = Date.parse("2026-12-12T16:45:21.866Z");
    const t2 = Date.parse("2026-12-12T16:59:59.999Z");
    const w1 = snapIntradayWindow(t1, 2);
    const w2 = snapIntradayWindow(t2, 2);
    expect(w1.startIso).toBe("2026-12-10T16:45:00.000Z");
    expect(w2.startIso).toBe("2026-12-10T16:45:00.000Z");
    expect(w1.endIso).toBe("2026-12-12T16:45:21.866Z");
  });

  it("normalizes millisecond-drifted bucket timestamps to canonical keys", () => {
    expect(normalizeBucketTime("2026-12-12T15:30:25.400Z")).toBe("2026-12-12T15:30:00.000Z");
    expect(normalizeBucketTime("2026-12-12T15:30:22.963Z")).toBe("2026-12-12T15:30:00.000Z");
    expect(normalizeBucketTime("2026-12-12T15:30:00.000Z")).toBe("2026-12-12T15:30:00.000Z");
    expect(isCanonicalBucketTime("2026-12-12T15:30:00.000Z")).toBe(true);
    expect(isCanonicalBucketTime("2026-12-12T15:30:21.866Z")).toBe(false);
    expect(normalizeBucketTime("not-a-date")).toBeNull();
  });

  it("deduplicates legacy intraday rows per 15-min slot preferring canonical keys", () => {
    const deduped = dedupeIntradayBuckets([
      { bucketTime: "2026-12-12T15:30:21.866Z", minuteOfDay: 1260, steps: 6 },
      { bucketTime: "2026-12-12T15:34:25.400Z", minuteOfDay: 1264, steps: 8 },
      { bucketTime: "2026-12-12T15:30:00.000Z", minuteOfDay: 1260, steps: 9 },
      { bucketTime: "2026-12-12T15:15:14.928Z", minuteOfDay: 1245, steps: 10 },
      { bucketTime: "2026-12-12T15:18:15.051Z", minuteOfDay: 1248, steps: 12 },
    ]);
    expect(deduped).toEqual([
      { bucketTime: "2026-12-12T15:18:15.051Z", minuteOfDay: 1248, steps: 12 },
      { bucketTime: "2026-12-12T15:30:00.000Z", minuteOfDay: 1260, steps: 9 },
    ]);
  });
});

describe("diff-before-write guards", () => {
  it("skips unchanged daily_metrics and preserves COALESCE semantics", () => {
    const stored = {
      steps: 8500,
      distanceM: 6.4,
      restingHr: 56,
      hrvMs: 48.2,
      sleepMinutes: 430,
    };
    expect(hasDailyMetricChanged(undefined, { steps: 100 })).toBe(true);
    expect(hasDailyMetricChanged(stored, { steps: 8500, hrvMs: 48.2 })).toBe(false);
    // Missing incoming fields (undefined/null) do NOT overwrite stored values
    expect(hasDailyMetricChanged(stored, { steps: undefined, restingHr: null })).toBe(false);
    // Changed metric DOES trigger write
    expect(hasDailyMetricChanged(stored, { steps: 8510 })).toBe(true);
  });

  it("skips unchanged sleep_sessions and sleep_stages", () => {
    const session = {
      date: "2026-12-12",
      startTime: "2026-12-11T22:30:00.000Z",
      endTime: "2026-12-12T06:00:00.000Z",
      utcOffsetSec: 14400,
      sleepType: "STAGES",
      minutesAsleep: 410,
      minutesAwake: 40,
      minutesInBed: 450,
      deepMinutes: 85,
      remMinutes: 100,
      lightMinutes: 225,
      awakeMinutes: 40,
      deviceName: "Pixel Watch",
    };
    expect(hasSleepSessionChanged(undefined, session)).toBe(true);
    expect(hasSleepSessionChanged(session, { ...session })).toBe(false);
    expect(hasSleepSessionChanged(session, { ...session, minutesAsleep: 412 })).toBe(true);

    const stages = [
      { startTime: "2026-12-11T22:30:00Z", endTime: "2026-12-11T23:00:00Z", stage: "LIGHT" },
      { startTime: "2026-12-11T23:00:00Z", endTime: "2026-12-11T23:45:00Z", stage: "DEEP" },
    ];
    expect(haveSleepStagesChanged(undefined, stages)).toBe(true);
    expect(haveSleepStagesChanged(stages, [...stages].reverse())).toBe(false);
    expect(haveSleepStagesChanged(stages, [])).toBe(false);
    expect(
      haveSleepStagesChanged(stages, [
        stages[0]!,
        { startTime: "2026-12-11T23:00:00Z", endTime: "2026-12-11T23:45:00Z", stage: "REM" },
      ]),
    ).toBe(true);
  });

  it("skips unchanged workouts, body measurements, intraday buckets, and user meta", () => {
    const workout = {
      date: "2026-12-12",
      startTime: "2026-12-12T07:00:00Z",
      endTime: "2026-12-12T07:45:00Z",
      durationSec: 2700,
      exerciseType: "RUNNING",
      displayName: "Morning Run",
      caloriesKcal: 420,
      distanceM: 7.5,
      steps: 6800,
      hrAvg: 152,
      hrMax: 174,
      hasGps: 1,
      deviceName: "Pixel Watch",
    };
    expect(hasWorkoutChanged(workout, { ...workout })).toBe(false);
    expect(hasWorkoutChanged(workout, { ...workout, caloriesKcal: null })).toBe(false);
    expect(hasWorkoutChanged(workout, { ...workout, caloriesKcal: 425 })).toBe(true);

    expect(hasBodyMeasurementChanged(72.5, 72.5)).toBe(false);
    expect(hasBodyMeasurementChanged(72.5, 72.4)).toBe(true);
    expect(hasBodyMeasurementChanged(undefined, 72.5)).toBe(true);

    const bucket = {
      date: "2026-12-12",
      minuteOfDay: 1200,
      hrAvg: 78.5,
      hrMin: 71,
      hrMax: 89,
      steps: 120,
      activeKcal: 12.4,
    };
    expect(hasIntradayBucketChanged(bucket, { ...bucket })).toBe(false);
    expect(hasIntradayBucketChanged(bucket, { date: "2026-12-12", minuteOfDay: 1200, steps: null })).toBe(false);
    expect(hasIntradayBucketChanged(bucket, { ...bucket, steps: 145 })).toBe(true);

    const meta = { timezone: "Asia/Dubai", unitsJson: '{"a":1}', profileJson: '{"age":30}' };
    expect(hasUserMetaChanged(meta, { timezone: "Asia/Dubai", unitsJson: null, profileJson: null })).toBe(false);
    expect(hasUserMetaChanged(meta, { ...meta })).toBe(false);
    expect(hasUserMetaChanged(meta, { ...meta, timezone: "UTC" })).toBe(true);
  });
});

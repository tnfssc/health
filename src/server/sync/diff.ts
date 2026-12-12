export const INTRADAY_BUCKET_MS = 15 * 60 * 1000;

export function snapIntradayWindow(
  nowMs: number,
  intradayDays: number,
): { startIso: string; endIso: string } {
  const rawStart = nowMs - intradayDays * 24 * 60 * 60 * 1000;
  const snappedStart = Math.floor(rawStart / INTRADAY_BUCKET_MS) * INTRADAY_BUCKET_MS;
  return {
    startIso: new Date(snappedStart).toISOString(),
    endIso: new Date(nowMs).toISOString(),
  };
}

/**
 * Snap any UTC ISO timestamp to its canonical 15-minute UTC boundary
 * (`YYYY-MM-DDTHH:{00|15|30|45}:00.000Z`). This ensures repeated syncs
 * always hit the same `(user_id, bucket_time)` primary key instead of
 * creating duplicate rows with drifting millisecond offsets.
 */
export function normalizeBucketTime(isoUtc: string | undefined): string | null {
  if (!isoUtc) return null;
  const ms = Date.parse(isoUtc);
  if (Number.isNaN(ms)) return null;
  const snapped = Math.floor(ms / INTRADAY_BUCKET_MS) * INTRADAY_BUCKET_MS;
  return new Date(snapped).toISOString();
}

export function isCanonicalBucketTime(isoUtc: string): boolean {
  const norm = normalizeBucketTime(isoUtc);
  return norm !== null && norm === isoUtc;
}

/**
 * Collapse any legacy duplicate rows that fall into the same 15-minute slot
 * (created before bucket timestamps were snapped to 15-minute boundaries).
 * Prefers canonical `:00.000Z` rows, falling back to the newest `bucketTime`.
 */
export function dedupeIntradayBuckets<T extends { bucketTime: string; minuteOfDay: number }>(
  rows: T[],
): T[] {
  const bySlot = new Map<number, T>();
  for (const row of rows) {
    const slot = Math.floor(row.minuteOfDay / 15) * 15;
    const prev = bySlot.get(slot);
    if (!prev) {
      bySlot.set(slot, row);
      continue;
    }
    const prevCanon = isCanonicalBucketTime(prev.bucketTime);
    const nextCanon = isCanonicalBucketTime(row.bucketTime);
    if (nextCanon && !prevCanon) {
      bySlot.set(slot, row);
    } else if (nextCanon === prevCanon && row.bucketTime.localeCompare(prev.bucketTime) > 0) {
      bySlot.set(slot, row);
    }
  }
  return [...bySlot.values()].sort((a, b) => a.minuteOfDay - b.minuteOfDay);
}

function numEq(a: number | null | undefined, b: number | null | undefined): boolean {
  const na = a ?? null;
  const nb = b ?? null;
  if (na === null && nb === null) return true;
  if (na === null || nb === null) return false;
  return Math.abs(na - nb) < 1e-9;
}

function strEq(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? null) === (b ?? null);
}

function coalesceNumChanged(
  existing: number | null | undefined,
  incoming: number | null | undefined,
): boolean {
  if (incoming === null || incoming === undefined) return false;
  return !numEq(existing, incoming);
}

export type StoredUserMeta = {
  timezone: string;
  unitsJson: string | null;
  profileJson: string | null;
};

export function hasUserMetaChanged(
  existing: StoredUserMeta | undefined,
  incoming: { timezone: string; unitsJson: string | null; profileJson: string | null },
): boolean {
  if (!existing) return true;
  const nextUnits = incoming.unitsJson ?? existing.unitsJson;
  const nextProfile = incoming.profileJson ?? existing.profileJson;
  return (
    existing.timezone !== incoming.timezone ||
    !strEq(existing.unitsJson, nextUnits) ||
    !strEq(existing.profileJson, nextProfile)
  );
}

export type DailyMetricFields = {
  steps?: number | null;
  distanceM?: number | null;
  totalKcal?: number | null;
  activeKcal?: number | null;
  fatBurnMin?: number | null;
  cardioMin?: number | null;
  peakMin?: number | null;
  hrAvg?: number | null;
  hrMin?: number | null;
  hrMax?: number | null;
  restingHr?: number | null;
  hrvMs?: number | null;
  hrvDeepRmssd?: number | null;
  hrvNonRemHr?: number | null;
  spo2Avg?: number | null;
  spo2Min?: number | null;
  spo2Max?: number | null;
  respRate?: number | null;
  skinTempC?: number | null;
  skinTempBaselineC?: number | null;
  sleepMinutes?: number | null;
  deepMinutes?: number | null;
  remMinutes?: number | null;
  lightMinutes?: number | null;
  awakeMinutes?: number | null;
};

const DAILY_METRIC_KEYS: ReadonlyArray<keyof DailyMetricFields> = [
  "steps",
  "distanceM",
  "totalKcal",
  "activeKcal",
  "fatBurnMin",
  "cardioMin",
  "peakMin",
  "hrAvg",
  "hrMin",
  "hrMax",
  "restingHr",
  "hrvMs",
  "hrvDeepRmssd",
  "hrvNonRemHr",
  "spo2Avg",
  "spo2Min",
  "spo2Max",
  "respRate",
  "skinTempC",
  "skinTempBaselineC",
  "sleepMinutes",
  "deepMinutes",
  "remMinutes",
  "lightMinutes",
  "awakeMinutes",
];

export function hasDailyMetricChanged(
  existing: DailyMetricFields | undefined,
  incoming: DailyMetricFields,
): boolean {
  if (!existing) return true;
  for (const key of DAILY_METRIC_KEYS) {
    if (coalesceNumChanged(existing[key], incoming[key])) return true;
  }
  return false;
}

export type SleepSessionFields = {
  date: string;
  startTime: string;
  endTime: string;
  utcOffsetSec: number;
  sleepType: string | null;
  minutesAsleep: number | null;
  minutesAwake: number | null;
  minutesInBed: number | null;
  deepMinutes: number | null;
  remMinutes: number | null;
  lightMinutes: number | null;
  awakeMinutes: number | null;
  deviceName: string | null;
};

export function hasSleepSessionChanged(
  existing: SleepSessionFields | undefined,
  incoming: SleepSessionFields,
): boolean {
  if (!existing) return true;
  return (
    existing.date !== incoming.date ||
    existing.startTime !== incoming.startTime ||
    existing.endTime !== incoming.endTime ||
    existing.utcOffsetSec !== incoming.utcOffsetSec ||
    !strEq(existing.sleepType, incoming.sleepType) ||
    !numEq(existing.minutesAsleep, incoming.minutesAsleep) ||
    !numEq(existing.minutesAwake, incoming.minutesAwake) ||
    !numEq(existing.minutesInBed, incoming.minutesInBed) ||
    !numEq(existing.deepMinutes, incoming.deepMinutes) ||
    !numEq(existing.remMinutes, incoming.remMinutes) ||
    !numEq(existing.lightMinutes, incoming.lightMinutes) ||
    !numEq(existing.awakeMinutes, incoming.awakeMinutes) ||
    !strEq(existing.deviceName, incoming.deviceName)
  );
}

export type SleepStageTuple = {
  startTime: string;
  endTime: string;
  stage: string;
};

export function sortSleepStages(stages: SleepStageTuple[]): SleepStageTuple[] {
  return [...stages].sort(
    (a, b) =>
      a.startTime.localeCompare(b.startTime) ||
      a.endTime.localeCompare(b.endTime) ||
      a.stage.localeCompare(b.stage),
  );
}

export function haveSleepStagesChanged(
  existing: SleepStageTuple[] | undefined,
  incoming: SleepStageTuple[],
): boolean {
  if (incoming.length === 0) return false;
  if (!existing || existing.length !== incoming.length) return true;
  const a = sortSleepStages(existing);
  const b = sortSleepStages(incoming);
  for (let i = 0; i < a.length; i++) {
    if (
      a[i]!.startTime !== b[i]!.startTime ||
      a[i]!.endTime !== b[i]!.endTime ||
      a[i]!.stage !== b[i]!.stage
    ) {
      return true;
    }
  }
  return false;
}

export type WorkoutFields = {
  date: string;
  startTime: string;
  endTime: string;
  durationSec: number | null;
  exerciseType: string;
  displayName: string | null;
  caloriesKcal: number | null;
  distanceM: number | null;
  steps: number | null;
  hrAvg: number | null;
  hrMax: number | null;
  hasGps: number;
  deviceName: string | null;
};

export function hasWorkoutChanged(
  existing: WorkoutFields | undefined,
  incoming: WorkoutFields,
): boolean {
  if (!existing) return true;
  return (
    existing.date !== incoming.date ||
    existing.startTime !== incoming.startTime ||
    existing.endTime !== incoming.endTime ||
    !numEq(existing.durationSec, incoming.durationSec) ||
    existing.exerciseType !== incoming.exerciseType ||
    !strEq(existing.displayName, incoming.displayName) ||
    coalesceNumChanged(existing.caloriesKcal, incoming.caloriesKcal) ||
    coalesceNumChanged(existing.distanceM, incoming.distanceM) ||
    coalesceNumChanged(existing.steps, incoming.steps) ||
    coalesceNumChanged(existing.hrAvg, incoming.hrAvg) ||
    coalesceNumChanged(existing.hrMax, incoming.hrMax) ||
    existing.hasGps !== incoming.hasGps ||
    !strEq(existing.deviceName, incoming.deviceName)
  );
}

export function hasBodyMeasurementChanged(
  existingValue: number | undefined,
  incomingValue: number,
): boolean {
  if (existingValue === undefined) return true;
  return !numEq(existingValue, incomingValue);
}

export type IntradayBucketFields = {
  date: string;
  minuteOfDay: number;
  hrAvg?: number | null;
  hrMin?: number | null;
  hrMax?: number | null;
  steps?: number | null;
  activeKcal?: number | null;
};

export function hasIntradayBucketChanged(
  existing: IntradayBucketFields | undefined,
  incoming: IntradayBucketFields,
): boolean {
  if (!existing) return true;
  return (
    existing.date !== incoming.date ||
    existing.minuteOfDay !== incoming.minuteOfDay ||
    coalesceNumChanged(existing.hrAvg, incoming.hrAvg) ||
    coalesceNumChanged(existing.hrMin, incoming.hrMin) ||
    coalesceNumChanged(existing.hrMax, incoming.hrMax) ||
    coalesceNumChanged(existing.steps, incoming.steps) ||
    coalesceNumChanged(existing.activeKcal, incoming.activeKcal)
  );
}

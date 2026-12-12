// Apple Health Webhook Ingest Parser (Health Auto Export & iOS Shortcuts JSON)
// Writes directly into the same normalized D1 tables as Google Health.

import { z } from "zod";
import type { AppEnv } from "../env.ts";

const appleMetricSampleSchema = z.object({
  date: z.string(),
  qty: z.number().optional(),
  Avg: z.number().optional(),
  Min: z.number().optional(),
  Max: z.number().optional(),
});

const applePayloadSchema = z.object({
  data: z
    .object({
      metrics: z
        .array(
          z.object({
            name: z.string(),
            units: z.string().optional(),
            data: z.array(appleMetricSampleSchema),
          }),
        )
        .optional(),
      workouts: z
        .array(
          z.object({
            id: z.string().optional(),
            name: z.string(),
            start: z.string(),
            end: z.string(),
            duration: z.number().optional(),
            activeEnergyBurned: z.object({ qty: z.number() }).optional(),
            distance: z.object({ qty: z.number(), units: z.string().optional() }).optional(),
            heartRateData: z.array(z.object({ Avg: z.number().optional(), Max: z.number().optional() })).optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  // Simple flat iOS Shortcut format fallback
  date: z.string().optional(),
  steps: z.number().optional(),
  resting_hr: z.number().optional(),
  hrv_ms: z.number().optional(),
  sleep_minutes: z.number().optional(),
  active_kcal: z.number().optional(),
});

function toDayKey(raw: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  if (m?.[1]) return m[1];
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

export async function ingestAppleHealthPayload(
  env: AppEnv,
  userId: string,
  payload: unknown,
): Promise<{ daysUpdated: number; workoutsUpdated: number }> {
  const parsed = applePayloadSchema.parse(payload);
  const now = Date.now();
  const byDay = new Map<string, Record<string, number>>();
  const ensure = (d: string) => {
    let row = byDay.get(d);
    if (!row) {
      row = {};
      byDay.set(d, row);
    }
    return row;
  };

  if (parsed.date) {
    const d = ensure(toDayKey(parsed.date));
    if (parsed.steps !== undefined) d["steps"] = Math.round(parsed.steps);
    if (parsed.resting_hr !== undefined) d["resting_hr"] = Math.round(parsed.resting_hr);
    if (parsed.hrv_ms !== undefined) d["hrv_ms"] = parsed.hrv_ms;
    if (parsed.sleep_minutes !== undefined) d["sleep_minutes"] = Math.round(parsed.sleep_minutes);
    if (parsed.active_kcal !== undefined) d["active_kcal"] = parsed.active_kcal;
  }

  for (const metric of parsed.data?.metrics ?? []) {
    const name = metric.name.toLowerCase();
    for (const sample of metric.data) {
      const d = ensure(toDayKey(sample.date));
      const val = sample.qty ?? sample.Avg;
      if (val === undefined) continue;
      if (name === "step_count") d["steps"] = (d["steps"] ?? 0) + Math.round(val);
      else if (name === "resting_heart_rate") d["resting_hr"] = Math.round(val);
      else if (name === "heart_rate_variability") d["hrv_ms"] = val;
      else if (name === "blood_oxygen_saturation") d["spo2_avg"] = val <= 1 ? val * 100 : val;
      else if (name === "respiratory_rate") d["resp_rate"] = val;
      else if (name === "active_energy") d["active_kcal"] = (d["active_kcal"] ?? 0) + val;
      else if (name === "walking_running_distance") {
        const isKm = (metric.units ?? "").toLowerCase().includes("km");
        const isMi = (metric.units ?? "").toLowerCase().includes("mi");
        const meters = isKm ? val * 1000 : isMi ? val * 1609.344 : val;
        d["distance_m"] = (d["distance_m"] ?? 0) + meters;
      } else if (name === "heart_rate") {
        if (sample.Avg !== undefined) d["hr_avg"] = sample.Avg;
        if (sample.Min !== undefined) d["hr_min"] = Math.round(sample.Min);
        if (sample.Max !== undefined) d["hr_max"] = Math.round(sample.Max);
      }
    }
  }

  const statements: D1PreparedStatement[] = [];
  for (const [date, vals] of byDay) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO daily_metrics (
          user_id, date, source, steps, distance_m, active_kcal,
          hr_avg, hr_min, hr_max, resting_hr, hrv_ms, spo2_avg, resp_rate, sleep_minutes, updated_at
        ) VALUES (?, ?, 'apple_health', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, date) DO UPDATE SET
          steps = COALESCE(excluded.steps, daily_metrics.steps),
          distance_m = COALESCE(excluded.distance_m, daily_metrics.distance_m),
          active_kcal = COALESCE(excluded.active_kcal, daily_metrics.active_kcal),
          hr_avg = COALESCE(excluded.hr_avg, daily_metrics.hr_avg),
          hr_min = COALESCE(excluded.hr_min, daily_metrics.hr_min),
          hr_max = COALESCE(excluded.hr_max, daily_metrics.hr_max),
          resting_hr = COALESCE(excluded.resting_hr, daily_metrics.resting_hr),
          hrv_ms = COALESCE(excluded.hrv_ms, daily_metrics.hrv_ms),
          spo2_avg = COALESCE(excluded.spo2_avg, daily_metrics.spo2_avg),
          resp_rate = COALESCE(excluded.resp_rate, daily_metrics.resp_rate),
          sleep_minutes = COALESCE(excluded.sleep_minutes, daily_metrics.sleep_minutes),
          updated_at = excluded.updated_at
        WHERE COALESCE(excluded.steps, daily_metrics.steps) IS NOT daily_metrics.steps
           OR COALESCE(excluded.distance_m, daily_metrics.distance_m) IS NOT daily_metrics.distance_m
           OR COALESCE(excluded.active_kcal, daily_metrics.active_kcal) IS NOT daily_metrics.active_kcal
           OR COALESCE(excluded.hr_avg, daily_metrics.hr_avg) IS NOT daily_metrics.hr_avg
           OR COALESCE(excluded.hr_min, daily_metrics.hr_min) IS NOT daily_metrics.hr_min
           OR COALESCE(excluded.hr_max, daily_metrics.hr_max) IS NOT daily_metrics.hr_max
           OR COALESCE(excluded.resting_hr, daily_metrics.resting_hr) IS NOT daily_metrics.resting_hr
           OR COALESCE(excluded.hrv_ms, daily_metrics.hrv_ms) IS NOT daily_metrics.hrv_ms
           OR COALESCE(excluded.spo2_avg, daily_metrics.spo2_avg) IS NOT daily_metrics.spo2_avg
           OR COALESCE(excluded.resp_rate, daily_metrics.resp_rate) IS NOT daily_metrics.resp_rate
           OR COALESCE(excluded.sleep_minutes, daily_metrics.sleep_minutes) IS NOT daily_metrics.sleep_minutes`,
      ).bind(
        userId,
        date,
        vals["steps"] ?? null,
        vals["distance_m"] ?? null,
        vals["active_kcal"] ?? null,
        vals["hr_avg"] ?? null,
        vals["hr_min"] ?? null,
        vals["hr_max"] ?? null,
        vals["resting_hr"] ?? null,
        vals["hrv_ms"] ?? null,
        vals["spo2_avg"] ?? null,
        vals["resp_rate"] ?? null,
        vals["sleep_minutes"] ?? null,
        now,
      ),
    );
  }

  let workoutsUpdated = 0;
  for (const w of parsed.data?.workouts ?? []) {
    const extId = w.id ?? `${w.name}-${w.start}`;
    const id = `apple:${userId}:${extId}`;
    const distMeters = w.distance
      ? (w.distance.units ?? "").toLowerCase().includes("km")
        ? w.distance.qty * 1000
        : w.distance.qty
      : null;
    statements.push(
      env.DB.prepare(
        `INSERT INTO workouts (
          id, user_id, source, external_id, date, start_time, end_time, duration_sec,
          exercise_type, display_name, calories_kcal, distance_m, updated_at
        ) VALUES (?, ?, 'apple_health', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, source, external_id) DO UPDATE SET
          calories_kcal = COALESCE(excluded.calories_kcal, workouts.calories_kcal),
          distance_m = COALESCE(excluded.distance_m, workouts.distance_m),
          updated_at = excluded.updated_at
        WHERE COALESCE(excluded.calories_kcal, workouts.calories_kcal) IS NOT workouts.calories_kcal
           OR COALESCE(excluded.distance_m, workouts.distance_m) IS NOT workouts.distance_m`,
      ).bind(
        id,
        userId,
        extId,
        toDayKey(w.start),
        w.start,
        w.end,
        w.duration ? Math.round(w.duration) : null,
        w.name.toUpperCase().replace(/\s+/g, "_"),
        w.name,
        w.activeEnergyBurned?.qty ?? null,
        distMeters,
        now,
      ),
    );
    workoutsUpdated++;
  }

  if (statements.length > 0) {
    await env.DB.batch(statements);
  }

  return { daysUpdated: byDay.size, workoutsUpdated };
}

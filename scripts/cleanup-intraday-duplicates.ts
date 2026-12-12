#!/usr/bin/env node
// One-time maintenance script to collapse legacy duplicate intraday_buckets rows
// (created before bucket timestamps were snapped to canonical 15-minute UTC boundaries)
// using a low-write table-swap (~3x fewer D1 writes than row-by-row DELETE).
//
// Usage:
//   node scripts/cleanup-intraday-duplicates.ts          # dry-run: show current vs deduplicated row counts
//   node scripts/cleanup-intraday-duplicates.ts --apply  # execute the table-swap rebuild in production D1
//
// Recommendation: run --apply right after 00:00 UTC when D1's daily 100k row-write quota resets.

import { execFileSync } from "node:child_process";

const DB_ID = "aef7811f-4033-4972-a707-675cff5b4ca9";
const apply = process.argv.includes("--apply");

function runSql(sql: string): string {
  return execFileSync("cf", ["d1", "query", DB_ID, "--sql", sql], { encoding: "utf8" });
}

const CANONICAL_EXPR =
  "strftime('%Y-%m-%dT%H:', bucket_time) || printf('%02d', (CAST(strftime('%M', bucket_time) AS INTEGER) / 15) * 15) || ':00.000Z'";

if (!apply) {
  console.log("Dry-run: inspecting intraday_buckets bloat (0 writes)...");
  const stats = runSql(`
    SELECT
      COUNT(*) AS total_rows,
      COUNT(DISTINCT user_id || '|' || (${CANONICAL_EXPR})) AS canonical_rows
    FROM intraday_buckets;
  `);
  console.log(stats);
  console.log("Re-run with --apply (ideally after 00:00 UTC quota reset) to rebuild intraday_buckets.");
  process.exit(0);
}

console.log("Rebuilding intraday_buckets via deduplicated table swap...");
const rebuildSql = `
DROP TABLE IF EXISTS intraday_buckets_clean;
CREATE TABLE intraday_buckets_clean (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  bucket_time TEXT NOT NULL,
  minute_of_day INTEGER NOT NULL,
  hr_avg REAL,
  hr_min INTEGER,
  hr_max INTEGER,
  steps INTEGER,
  active_kcal REAL,
  PRIMARY KEY (user_id, bucket_time)
);
WITH ranked AS (
  SELECT
    user_id,
    date,
    (${CANONICAL_EXPR}) AS canonical_time,
    minute_of_day,
    hr_avg,
    hr_min,
    hr_max,
    steps,
    active_kcal,
    ROW_NUMBER() OVER (
      PARTITION BY user_id, (${CANONICAL_EXPR})
      ORDER BY
        (bucket_time = (${CANONICAL_EXPR})) DESC,
        ((hr_avg IS NOT NULL) + (steps IS NOT NULL) + (active_kcal IS NOT NULL)) DESC,
        bucket_time DESC
    ) AS rn
  FROM intraday_buckets
)
INSERT INTO intraday_buckets_clean (user_id, date, bucket_time, minute_of_day, hr_avg, hr_min, hr_max, steps, active_kcal)
SELECT user_id, date, canonical_time, (minute_of_day / 15) * 15, hr_avg, hr_min, hr_max, steps, active_kcal
FROM ranked
WHERE rn = 1;
DROP TABLE intraday_buckets;
ALTER TABLE intraday_buckets_clean RENAME TO intraday_buckets;
CREATE INDEX IF NOT EXISTS idx_intraday_user_date ON intraday_buckets(user_id, date, minute_of_day);
`;

console.log(runSql(rebuildSql));
console.log("Done! Verifying final row count:");
console.log(runSql("SELECT COUNT(*) AS remaining_rows FROM intraday_buckets;"));

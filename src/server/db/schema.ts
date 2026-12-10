import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  avatarUrl: text("avatar_url"),
  role: text("role").notNull().default("user"),
  status: text("status").notNull().default("active"),
  timezone: text("timezone").notNull().default("UTC"),
  leaderboardVisible: integer("leaderboard_visible").notNull().default(1),
  unitsJson: text("units_json"),
  profileJson: text("profile_json"),
  googleSub: text("google_sub").unique(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const dataSources = sqliteTable("data_sources", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  provider: text("provider").notNull(),
  status: text("status").notNull().default("connected"),
  externalUserId: text("external_user_id"),
  refreshTokenEnc: text("refresh_token_enc"),
  accessTokenEnc: text("access_token_enc"),
  accessExpiresAt: integer("access_expires_at"),
  ingestTokenHash: text("ingest_token_hash"),
  scopes: text("scopes"),
  devicesJson: text("devices_json"),
  lastSyncAt: integer("last_sync_at"),
  lastSyncStatus: text("last_sync_status"),
  lastSyncError: text("last_sync_error"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const dailyMetrics = sqliteTable("daily_metrics", {
  userId: text("user_id").notNull(),
  date: text("date").notNull(),
  source: text("source").notNull().default("google_health"),
  steps: integer("steps"),
  distanceM: real("distance_m"),
  totalKcal: real("total_kcal"),
  activeKcal: real("active_kcal"),
  fatBurnMin: integer("fat_burn_min"),
  cardioMin: integer("cardio_min"),
  peakMin: integer("peak_min"),
  hrAvg: real("hr_avg"),
  hrMin: integer("hr_min"),
  hrMax: integer("hr_max"),
  restingHr: integer("resting_hr"),
  hrvMs: real("hrv_ms"),
  hrvDeepRmssd: real("hrv_deep_rmssd"),
  hrvNonRemHr: integer("hrv_non_rem_hr"),
  spo2Avg: real("spo2_avg"),
  spo2Min: real("spo2_min"),
  spo2Max: real("spo2_max"),
  respRate: real("resp_rate"),
  skinTempC: real("skin_temp_c"),
  skinTempBaselineC: real("skin_temp_baseline_c"),
  sleepMinutes: integer("sleep_minutes"),
  deepMinutes: integer("deep_minutes"),
  remMinutes: integer("rem_minutes"),
  lightMinutes: integer("light_minutes"),
  awakeMinutes: integer("awake_minutes"),
  updatedAt: integer("updated_at").notNull(),
});

export const sleepSessions = sqliteTable("sleep_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  source: text("source").notNull().default("google_health"),
  externalId: text("external_id").notNull(),
  date: text("date").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  utcOffsetSec: integer("utc_offset_sec").notNull().default(0),
  sleepType: text("sleep_type"),
  minutesAsleep: integer("minutes_asleep"),
  minutesAwake: integer("minutes_awake"),
  minutesInBed: integer("minutes_in_bed"),
  deepMinutes: integer("deep_minutes"),
  remMinutes: integer("rem_minutes"),
  lightMinutes: integer("light_minutes"),
  awakeMinutes: integer("awake_minutes"),
  deviceName: text("device_name"),
  updatedAt: integer("updated_at").notNull(),
});

export const sleepStages = sqliteTable("sleep_stages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: text("session_id").notNull(),
  userId: text("user_id").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  stage: text("stage").notNull(),
});

export const intradayBuckets = sqliteTable("intraday_buckets", {
  userId: text("user_id").notNull(),
  date: text("date").notNull(),
  bucketTime: text("bucket_time").notNull(),
  minuteOfDay: integer("minute_of_day").notNull(),
  hrAvg: real("hr_avg"),
  hrMin: integer("hr_min"),
  hrMax: integer("hr_max"),
  steps: integer("steps"),
  activeKcal: real("active_kcal"),
});

export const workouts = sqliteTable("workouts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  source: text("source").notNull().default("google_health"),
  externalId: text("external_id").notNull(),
  date: text("date").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  durationSec: integer("duration_sec"),
  exerciseType: text("exercise_type").notNull(),
  displayName: text("display_name"),
  caloriesKcal: real("calories_kcal"),
  distanceM: real("distance_m"),
  steps: integer("steps"),
  hrAvg: real("hr_avg"),
  hrMax: integer("hr_max"),
  hasGps: integer("has_gps").notNull().default(0),
  deviceName: text("device_name"),
  rawJson: text("raw_json"),
  updatedAt: integer("updated_at").notNull(),
});

export const bodyMeasurements = sqliteTable("body_measurements", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  source: text("source").notNull().default("google_health"),
  externalId: text("external_id").notNull(),
  kind: text("kind").notNull(),
  measuredAt: text("measured_at").notNull(),
  date: text("date").notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const oauthClients = sqliteTable("oauth_clients", {
  clientId: text("client_id").primaryKey(),
  clientName: text("client_name"),
  redirectUris: text("redirect_uris").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const oauthPending = sqliteTable("oauth_pending", {
  state: text("state").primaryKey(),
  kind: text("kind").notNull(),
  userId: text("user_id"),
  clientId: text("client_id"),
  redirectUri: text("redirect_uri"),
  codeChallenge: text("code_challenge"),
  clientState: text("client_state"),
  googleVerifier: text("google_verifier").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export const oauthCodes = sqliteTable("oauth_codes", {
  codeHash: text("code_hash").primaryKey(),
  userId: text("user_id").notNull(),
  clientId: text("client_id").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  codeChallenge: text("code_challenge").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export const oauthTokens = sqliteTable("oauth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  kind: text("kind").notNull(),
  userId: text("user_id").notNull(),
  clientId: text("client_id").notNull(),
  clientName: text("client_name"),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  lastUsedAt: integer("last_used_at"),
  createdAt: integer("created_at").notNull(),
});

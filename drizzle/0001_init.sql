-- Pre-created invite-only user accounts.
-- Admins insert a row (email, status='active') to grant access.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  status TEXT NOT NULL DEFAULT 'active',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  units_json TEXT,
  profile_json TEXT,
  google_sub TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Connected health data sources (google_health, apple_health, whoop, withings, etc.)
CREATE TABLE IF NOT EXISTS data_sources (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected',
  external_user_id TEXT,
  refresh_token_enc TEXT,
  access_token_enc TEXT,
  access_expires_at INTEGER,
  ingest_token_hash TEXT UNIQUE,
  scopes TEXT,
  devices_json TEXT,
  last_sync_at INTEGER,
  last_sync_status TEXT,
  last_sync_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, provider)
);

-- Normalized daily summary metrics (1 row per user per civil YYYY-MM-DD date)
CREATE TABLE IF NOT EXISTS daily_metrics (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'google_health',
  steps INTEGER,
  distance_m REAL,
  total_kcal REAL,
  active_kcal REAL,
  fat_burn_min INTEGER,
  cardio_min INTEGER,
  peak_min INTEGER,
  hr_avg REAL,
  hr_min INTEGER,
  hr_max INTEGER,
  resting_hr INTEGER,
  hrv_ms REAL,
  hrv_deep_rmssd REAL,
  hrv_non_rem_hr INTEGER,
  spo2_avg REAL,
  spo2_min REAL,
  spo2_max REAL,
  resp_rate REAL,
  skin_temp_c REAL,
  skin_temp_baseline_c REAL,
  sleep_minutes INTEGER,
  deep_minutes INTEGER,
  rem_minutes INTEGER,
  light_minutes INTEGER,
  awake_minutes INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, date)
);

-- Sleep sessions (with exact start/end timestamps & stage totals)
CREATE TABLE IF NOT EXISTS sleep_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'google_health',
  external_id TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  utc_offset_sec INTEGER NOT NULL DEFAULT 0,
  sleep_type TEXT,
  minutes_asleep INTEGER,
  minutes_awake INTEGER,
  minutes_in_bed INTEGER,
  deep_minutes INTEGER,
  rem_minutes INTEGER,
  light_minutes INTEGER,
  awake_minutes INTEGER,
  device_name TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, source, external_id)
);
CREATE INDEX IF NOT EXISTS idx_sleep_sessions_user_date ON sleep_sessions(user_id, date DESC);

-- Minute-level sleep stage intervals for hypnogram rendering & deep inspection
CREATE TABLE IF NOT EXISTS sleep_stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sleep_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  stage TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sleep_stages_session ON sleep_stages(session_id, start_time);

-- 15-minute intraday buckets (HR + steps + active kcal) for the 24h Day Inspector
CREATE TABLE IF NOT EXISTS intraday_buckets (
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
CREATE INDEX IF NOT EXISTS idx_intraday_user_date ON intraday_buckets(user_id, date, minute_of_day);

-- Workouts / exercise sessions
CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'google_health',
  external_id TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  duration_sec INTEGER,
  exercise_type TEXT NOT NULL,
  display_name TEXT,
  calories_kcal REAL,
  distance_m REAL,
  steps INTEGER,
  hr_avg REAL,
  hr_max INTEGER,
  has_gps INTEGER NOT NULL DEFAULT 0,
  device_name TEXT,
  raw_json TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, source, external_id)
);
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts(user_id, start_time DESC);

-- Body measurements (weight, height, body fat)
CREATE TABLE IF NOT EXISTS body_measurements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'google_health',
  external_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  measured_at TEXT NOT NULL,
  date TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, source, kind, external_id)
);
CREATE INDEX IF NOT EXISTS idx_body_user_kind_date ON body_measurements(user_id, kind, measured_at DESC);

-- OAuth 2.1 Authorization Server tables for MCP clients (DCR, PKCE, rotating tokens)
CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_name TEXT,
  redirect_uris TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_pending (
  state TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  user_id TEXT,
  client_id TEXT,
  redirect_uri TEXT,
  code_challenge TEXT,
  client_state TEXT,
  google_verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  client_name TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_oauth_tokens_user ON oauth_tokens(user_id);

-- Personal API keys for MCP clients that don't support OAuth/DCR
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  last_used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);

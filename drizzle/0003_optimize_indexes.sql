-- Date-range indexes for private leaderboard queries so they never full-scan daily_metrics or workouts
CREATE INDEX IF NOT EXISTS idx_daily_metrics_date ON daily_metrics(date, user_id);
CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date, user_id);

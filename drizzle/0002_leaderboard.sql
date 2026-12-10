-- Private member leaderboard visibility (shared by default for signed-in members; opt-out anytime)
ALTER TABLE users ADD COLUMN leaderboard_visible INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS ai_usage (
 user_id TEXT NOT NULL, day TEXT NOT NULL, requests INTEGER NOT NULL CHECK(requests>=0),
 PRIMARY KEY(user_id,day)
);
CREATE TABLE IF NOT EXISTS ai_daily_total (
 day TEXT PRIMARY KEY, requests INTEGER NOT NULL CHECK(requests>=0)
);

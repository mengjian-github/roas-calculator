-- Site's own analytics events (track() posts to /api/_site/events) and the
-- rate-limit table the Worker's limiter reads.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_key ON rate_limits (key, created_at);

CREATE TABLE IF NOT EXISTS site_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  props TEXT,
  probe INTEGER NOT NULL DEFAULT 0,
  received_at INTEGER NOT NULL
);

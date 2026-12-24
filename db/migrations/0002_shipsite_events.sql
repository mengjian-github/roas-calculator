-- Measurement events: the site's own helper sends POST /api/_site/events
-- (one helper, one row per event that actually happened; owner-accounts,
-- "Events"). Additive only — table and indexes, no trigger, no cleanup:
-- a separate 90-day cleanup needs the owner's explicit authorization and is
-- never a side effect of an insert.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY CHECK (id LIKE 'evt_' || length(id) = 20),
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_occurred_at
  ON shipsite_events (name, occurred_at);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at
  ON shipsite_events (occurred_at);

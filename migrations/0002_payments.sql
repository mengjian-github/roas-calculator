-- Payments: opaque orders persisted before redirect, signed provider events
-- (same shape the shared fulfillment reads) and active entitlements.
CREATE TABLE IF NOT EXISTS shipsite_orders (
  order_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  price_id TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  user_sub TEXT,
  user_email TEXT,
  stripe_session_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_session ON shipsite_orders (stripe_session_id);

CREATE TABLE IF NOT EXISTS shipsite_payments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  order_key TEXT,
  kind TEXT NOT NULL,
  project_id TEXT NOT NULL,
  order_id TEXT,
  customer_id TEXT,
  user_email TEXT,
  tier TEXT,
  amount_cents INTEGER,
  currency TEXT,
  livemode INTEGER,
  status TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_event ON shipsite_payments (event_id);

CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  user_sub TEXT,
  customer_id TEXT,
  user_email TEXT,
  tier TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entitlements_project ON shipsite_entitlements (project_id, user_sub, user_email, status);

-- Paid entitlements, written by fulfillStripeEvent() in backend/stripe-fulfill.mjs
-- (shared by /api/pay/webhook and the platform relay mount). One row per
-- buyer + project; status 'active' while the plan is live, 'cancelled' once
-- the subscription is deleted or the charge is refunded. handleAuthMe reads
-- the tier from here to answer GET /api/auth/me.
CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  user_sub TEXT,
  customer_id TEXT,
  user_email TEXT,
  tier TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_entitlements_customer
  ON shipsite_entitlements (project_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_shipsite_entitlements_email
  ON shipsite_entitlements (project_id, user_email);

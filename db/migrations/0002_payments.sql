-- Stripe fulfillment records, written by fulfillStripeEvent() in worker.mjs
-- (shared by /api/pay/webhook and the platform relay mount, owner-accounts
-- "Webhook and relay"). One row per Stripe event id actually processed;
-- `order_key` (order / subscription / refund id) deduplicates the business
-- effect across retries and across both paths. Refunded/voided rows are
-- UPDATEd, never duplicated.
CREATE TABLE IF NOT EXISTS shipsite_payments (
  event_id TEXT PRIMARY KEY,
  order_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  project_id TEXT NOT NULL,
  order_id TEXT,
  customer_id TEXT,
  user_email TEXT,
  tier TEXT,
  amount_cents INTEGER,
  currency TEXT,
  livemode INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  payload TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_payments_order_key
  ON shipsite_payments (order_key, kind);

-- The plan's contact table (owner-accounts, "Contact messages"): one row per
-- submission. The Worker inserts with id "msg_" + 16 hex, the page path it was
-- sent from, a payload JSON with name, email and message, and an ISO time.
-- Created because this database had no row table for the form; the earlier
-- contact_messages table stays, so old rows keep their reader.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

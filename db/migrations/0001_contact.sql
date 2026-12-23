-- Contact messages: the form on /contact/ posts to POST /api/_site/contact,
-- which stores each message here so the site owner can read it (owner-accounts,
-- Contact messages). One row per submission; `created_at` is what the Studio
-- inbox orders by.
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  route TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
  ON contact_messages (created_at);

-- Rate limiting for the contact endpoint, counted in D1 (owner-accounts).
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_key_created_at
  ON rate_limits (key, created_at);

-- Stranger Chat — PostgreSQL 16 Schema
-- Privacy rule: live chat messages are NEVER stored here.
-- Only reported chat snapshots, bans, appeals, and aggregate counters live in Postgres.

CREATE TABLE IF NOT EXISTS reports (
  id                    UUID PRIMARY KEY,
  room_id               TEXT NOT NULL,
  reporter_session_hash TEXT NOT NULL,
  reported_session_hash TEXT,
  reported_ip_hash      TEXT,
  reason                TEXT NOT NULL CHECK (reason IN ('spam', 'bot', 'harassment', 'under_18', 'danger')),
  note                  TEXT,
  transcript            JSONB NOT NULL DEFAULT '[]'::jsonb,
  status                TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'actioned', 'dismissed')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status_created
  ON reports (status, created_at DESC);

CREATE TABLE IF NOT EXISTS bans (
  id            UUID PRIMARY KEY,
  ban_code      TEXT UNIQUE NOT NULL,
  session_hash  TEXT,
  ip_hash       TEXT,
  reason        TEXT NOT NULL,
  expires_at    TIMESTAMPTZ, -- NULL means permanent
  lifted_at     TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bans_lookup
  ON bans (session_hash, ip_hash)
  WHERE lifted_at IS NULL;

CREATE TABLE IF NOT EXISTS appeals (
  id          UUID PRIMARY KEY,
  ban_id      UUID NOT NULL REFERENCES bans(id) ON DELETE CASCADE,
  ban_code    TEXT NOT NULL,
  message     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appeals_ban_code
  ON appeals (ban_code, created_at DESC);

CREATE TABLE IF NOT EXISTS daily_metrics (
  day              DATE PRIMARY KEY,
  matches_created  INTEGER NOT NULL DEFAULT 0,
  messages_sent    INTEGER NOT NULL DEFAULT 0,
  reports_filed    INTEGER NOT NULL DEFAULT 0
);

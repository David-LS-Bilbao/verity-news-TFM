-- The version-zero catalogue remains immutable. Only edits and additions are stored.
CREATE TABLE rss_feed_overrides (
  id TEXT PRIMARY KEY, version INTEGER NOT NULL CHECK (version > 0),
  name TEXT NOT NULL, category TEXT NOT NULL, url TEXT NOT NULL, active BOOLEAN NOT NULL,
  UNIQUE (category, url)
);

CREATE TABLE rss_feed_operations (
  id UUID PRIMARY KEY, actor_uid TEXT NOT NULL, action TEXT NOT NULL CHECK (action IN ('feed','sync')),
  target TEXT NOT NULL, reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 500),
  idempotency_key UUID NOT NULL, payload_hash TEXT NOT NULL,
  before_json JSONB, after_json JSONB,
  status TEXT NOT NULL CHECK (status IN ('PENDING','COMPLETED','FAILED','PARTIAL')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), finished_at TIMESTAMPTZ,
  UNIQUE (actor_uid, idempotency_key)
);
CREATE INDEX rss_feed_operations_recent ON rss_feed_operations(started_at DESC, id DESC);
CREATE UNIQUE INDEX rss_one_pending_manual_per_feed ON rss_feed_operations(target) WHERE status = 'PENDING';

CREATE TABLE rss_feed_attempts (
  id UUID PRIMARY KEY, feed_id TEXT NOT NULL, version INTEGER NOT NULL, run_id UUID NOT NULL,
  operation_id UUID UNIQUE REFERENCES rss_feed_operations(id),
  status TEXT NOT NULL CHECK (status IN ('PENDING','COMPLETED','FAILED','PARTIAL')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), finished_at TIMESTAMPTZ,
  valid INTEGER, created INTEGER, repeated INTEGER, failed INTEGER, error TEXT,
  CHECK (created >= 0 AND repeated >= 0 AND failed >= 0 AND valid >= created + repeated)
);
CREATE UNIQUE INDEX rss_one_live_attempt_per_feed ON rss_feed_attempts(feed_id) WHERE status = 'PENDING';
CREATE INDEX rss_feed_attempts_recent ON rss_feed_attempts(started_at DESC, id DESC);
CREATE INDEX rss_feed_attempts_by_run ON rss_feed_attempts(run_id);

-- New table only. The durable pending row is the MBA single-writer fence, including across restarts.
CREATE TABLE mba_feed_operations (
  id UUID PRIMARY KEY,
  actor_uid TEXT NOT NULL,
  request_key UUID NOT NULL,
  fingerprint TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('feed','outlet','sync')),
  target TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 500),
  status TEXT NOT NULL CHECK (status IN ('PENDING','COMPLETED','FAILED','PARTIAL')),
  started_at TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  finished_at TIMESTAMPTZ(3),
  before_state JSONB,
  after_state JSONB,
  valid INTEGER CHECK (valid >= 0),
  created INTEGER CHECK (created >= 0),
  repeated INTEGER CHECK (repeated >= 0),
  failed INTEGER CHECK (failed >= 0),
  error TEXT,
  CHECK ((status = 'PENDING') = (finished_at IS NULL)),
  CHECK (valid IS NULL OR valid = created + repeated)
);
CREATE UNIQUE INDEX mba_feed_operations_actor_uid_request_key_key ON mba_feed_operations (actor_uid, request_key);
CREATE UNIQUE INDEX mba_feed_operations_single_pending ON mba_feed_operations (status) WHERE status = 'PENDING';
CREATE INDEX mba_feed_operations_started_at_id_idx ON mba_feed_operations (started_at, id);
CREATE INDEX mba_feed_operations_action_started_at_id_idx ON mba_feed_operations (action, started_at, id);

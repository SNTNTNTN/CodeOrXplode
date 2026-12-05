CREATE TABLE offline_tickets (
  session_id TEXT PRIMARY KEY,
  seed TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  module_id TEXT NOT NULL,
  settings TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  participant_id TEXT,
  difficulty TEXT NOT NULL,
  issued_at_ms INTEGER NOT NULL
);

CREATE TABLE offline_imports (
  import_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE REFERENCES offline_tickets (session_id),
  payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  claimed_status TEXT NOT NULL,
  claimed_elapsed_ms INTEGER NOT NULL,
  claimed_strikes INTEGER NOT NULL,
  claimed_score_ms INTEGER,
  replayed_valid INTEGER NOT NULL CHECK (replayed_valid IN (0, 1)),
  validation_errors TEXT NOT NULL,
  replay_result TEXT,
  reason TEXT,
  submitted_at_ms INTEGER NOT NULL,
  reviewed_at_ms INTEGER
);

CREATE INDEX offline_imports_status_idx ON offline_imports (status, submitted_at_ms);

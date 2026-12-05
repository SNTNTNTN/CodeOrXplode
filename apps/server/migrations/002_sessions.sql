ALTER TABLE sessions ADD COLUMN player_token_hash TEXT;
ALTER TABLE sessions ADD COLUMN participant_id TEXT;
ALTER TABLE sessions ADD COLUMN nickname TEXT;
ALTER TABLE sessions ADD COLUMN difficulty TEXT;

CREATE INDEX sessions_status_idx ON sessions (status);

ALTER TABLE results ADD COLUMN solved_modules INTEGER NOT NULL DEFAULT 0;
ALTER TABLE results ADD COLUMN difficulty TEXT;

CREATE UNIQUE INDEX events_name_unique_idx ON events (name);

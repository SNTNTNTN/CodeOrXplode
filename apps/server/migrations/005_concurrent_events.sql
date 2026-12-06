DROP INDEX IF EXISTS events_single_active_idx;

ALTER TABLE events ADD COLUMN is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0, 1));

UPDATE events SET is_current = 1 WHERE active = 1;

CREATE UNIQUE INDEX events_single_current_idx ON events (is_current) WHERE is_current = 1;

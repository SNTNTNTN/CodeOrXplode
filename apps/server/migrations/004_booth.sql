ALTER TABLE events ADD COLUMN settings TEXT;
ALTER TABLE events ADD COLUMN created_at_ms INTEGER;
ALTER TABLE events ADD COLUMN closed_at_ms INTEGER;
ALTER TABLE events ADD COLUMN reward_starts_at_ms INTEGER;
ALTER TABLE events ADD COLUMN reward_duration_ms INTEGER;
ALTER TABLE events ADD COLUMN reward_windows INTEGER NOT NULL DEFAULT 1 CHECK (reward_windows >= 1);

CREATE UNIQUE INDEX events_single_active_idx ON events (active) WHERE active = 1;

ALTER TABLE sessions ADD COLUMN settings TEXT;

ALTER TABLE offline_tickets ADD COLUMN event_id INTEGER REFERENCES events (id);

ALTER TABLE rewards ADD COLUMN tier TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE rewards ADD COLUMN initial_stock INTEGER NOT NULL DEFAULT 0 CHECK (initial_stock >= 0);
ALTER TABLE rewards ADD COLUMN threshold_description TEXT NOT NULL DEFAULT '';
ALTER TABLE rewards ADD COLUMN max_score_ms INTEGER;

CREATE INDEX rewards_event_id_idx ON rewards (event_id);

ALTER TABLE claims ADD COLUMN event_id INTEGER REFERENCES events (id);
ALTER TABLE claims ADD COLUMN participant_id TEXT;
ALTER TABLE claims ADD COLUMN window_index INTEGER NOT NULL DEFAULT 0;
ALTER TABLE claims ADD COLUMN created_at_ms INTEGER;
ALTER TABLE claims ADD COLUMN claimed_at_ms INTEGER;

CREATE UNIQUE INDEX claims_event_participant_idx ON claims (event_id, participant_id);
CREATE INDEX claims_reward_id_idx ON claims (reward_id, window_index);

ALTER TABLE sessions ADD COLUMN attempt INTEGER;

UPDATE sessions
SET attempt = (
  SELECT COUNT(*)
  FROM sessions previous
  WHERE previous.event_id IS sessions.event_id
    AND previous.id <= sessions.id
    AND json_extract(previous.state, '$.round.status') <> 'waiting'
    AND (
      lower(trim(previous.nickname)) = lower(trim(sessions.nickname))
      OR (previous.participant_id IS NOT NULL AND previous.participant_id = sessions.participant_id)
    )
)
WHERE json_extract(state, '$.round.status') <> 'waiting';

CREATE INDEX sessions_event_attempt_idx ON sessions (event_id, attempt);

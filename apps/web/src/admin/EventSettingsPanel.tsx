import { useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_MODULE_COUNT_BY_DIFFICULTY,
  type DifficultyLevel,
  type DraftEventSettings,
  type EventSummary,
  type ModuleCatalogEntry,
  type SpectatorSessionSummary,
} from './booth-contract';
import {
  validateEventSettings,
  validateNewEventName,
  type ValidationErrors,
} from './settings-validation';

const DIFFICULTIES: readonly DifficultyLevel[] = ['easy', 'normal', 'hard'];

export interface EventSettingsPanelProps {
  readonly events: readonly EventSummary[];
  readonly settings: DraftEventSettings | null;
  readonly catalog: readonly ModuleCatalogEntry[];
  readonly activeSessions: readonly SpectatorSessionSummary[];
  readonly onSelectEvent: (eventId: string) => Promise<void>;
  readonly onCreateEvent: (eventName: string) => Promise<void>;
  readonly onSaveSettings: (patch: Omit<DraftEventSettings, 'eventId'>) => Promise<void>;
  readonly onStartRound: () => Promise<void>;
  readonly onToggleAccepting: () => Promise<void>;
  readonly onResetSession: (sessionId: string) => Promise<void>;
  readonly onResetSpectator: () => Promise<void>;
  readonly onCloseEvent: (eventId: string) => Promise<void>;
}

export function EventSettingsPanel({
  events,
  settings,
  catalog,
  activeSessions,
  onSelectEvent,
  onCreateEvent,
  onSaveSettings,
  onStartRound,
  onToggleAccepting,
  onResetSession,
  onResetSpectator,
  onCloseEvent,
}: EventSettingsPanelProps) {
  const [eventName, setEventName] = useState('');
  const [durationSeconds, setDurationSeconds] = useState('180');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('normal');
  const [moduleCount, setModuleCount] = useState('4');
  const [activeModuleTypes, setActiveModuleTypes] = useState<string[]>([]);
  const [maxStrikes, setMaxStrikes] = useState('3');
  const [strikePenaltySeconds, setStrikePenaltySeconds] = useState('15');
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newEventName, setNewEventName] = useState('');
  const [newEventError, setNewEventError] = useState<string | null>(null);
  const [confirmSessionId, setConfirmSessionId] = useState<string | null>(null);
  const [confirmCloseEvent, setConfirmCloseEvent] = useState(false);

  useEffect(() => {
    if (!settings) {
      return;
    }
    setEventName(settings.eventName);
    setDurationSeconds(String(Math.round(settings.durationMs / 1000)));
    setDifficulty(settings.difficulty);
    setModuleCount(String(settings.moduleCount));
    setActiveModuleTypes([...settings.activeModuleTypes]);
    setMaxStrikes(String(settings.maxStrikes));
    setStrikePenaltySeconds(String(Math.round(settings.strikePenaltyMs / 1000)));
    setFieldErrors({});
    setConfirmCloseEvent(false);
    setConfirmSessionId(null);
  }, [settings]);

  if (!settings) {
    return (
      <section className="booth-section">
        <p className="booth-muted">Loading event settings...</p>
      </section>
    );
  }

  const activeSettings = settings;
  const activeEvents = events.filter((event) => event.status === 'active');
  const closedEvents = events.filter((event) => event.status === 'closed');
  const selectedEvent = events.find((event) => event.eventId === activeSettings.eventId);
  const isClosedEvent = selectedEvent?.status === 'closed';

  function handleDifficultyChange(nextDifficulty: DifficultyLevel) {
    setDifficulty(nextDifficulty);
    setModuleCount(String(DEFAULT_MODULE_COUNT_BY_DIFFICULTY[nextDifficulty]));
  }

  function handleToggleModule(moduleType: string) {
    setActiveModuleTypes((current) =>
      current.includes(moduleType)
        ? current.filter((item) => item !== moduleType)
        : [...current, moduleType],
    );
  }

  async function handleCreateEventSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validateNewEventName(
      newEventName,
      events.map((item) => item.eventName),
    );
    if (error) {
      setNewEventError(error);
      return;
    }
    setNewEventError(null);
    await onCreateEvent(newEventName.trim());
    setNewEventName('');
  }

  async function handleSettingsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveFeedback(null);

    const candidate: Omit<DraftEventSettings, 'eventId'> = {
      eventName: eventName.trim(),
      durationMs: Math.round(Number(durationSeconds) * 1000),
      difficulty,
      moduleCount: Number(moduleCount),
      activeModuleTypes,
      maxStrikes: Number(maxStrikes),
      strikePenaltyMs: Math.round(Number(strikePenaltySeconds) * 1000),
      acceptingSessions: activeSettings.acceptingSessions,
    };

    const otherEventNames = events
      .filter((item) => item.eventId !== activeSettings.eventId)
      .map((item) => item.eventName);
    const errors = validateEventSettings(candidate, otherEventNames);
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      setSaving(true);
      await onSaveSettings(candidate);
      setSaveFeedback('Saved. New settings apply to upcoming rounds only.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmResetSession(sessionId: string) {
    setConfirmSessionId(null);
    await onResetSession(sessionId);
  }

  async function handleConfirmCloseEvent() {
    setConfirmCloseEvent(false);
    await onCloseEvent(activeSettings.eventId);
  }

  return (
    <div className="booth-stack">
      <section className="booth-section">
        <div className="booth-section-header">
          <h2>Booth Events</h2>
          <span className="booth-pill">
            {activeEvents.length} active · {closedEvents.length} archived
          </span>
        </div>

        <div className="booth-event-bar">
          <label className="booth-field">
            <span>Selected Event</span>
            <select
              className="booth-input"
              value={settings.eventId}
              onChange={(event) => void onSelectEvent(event.target.value)}
            >
              {activeEvents.map((item) => (
                <option key={item.eventId} value={item.eventId}>
                  {item.eventName} (active)
                </option>
              ))}
              {closedEvents.map((item) => (
                <option key={item.eventId} value={item.eventId}>
                  {item.eventName} (closed)
                </option>
              ))}
            </select>
          </label>

          <form className="booth-inline-form" onSubmit={handleCreateEventSubmit}>
            <label className="booth-field">
              <span>Open New Concurrent Event</span>
              <input
                type="text"
                className="booth-input"
                placeholder="e.g. Day 2 Finals"
                value={newEventName}
                onChange={(event) => {
                  setNewEventName(event.target.value);
                  setNewEventError(null);
                }}
              />
            </label>
            <button type="submit" className="booth-btn booth-btn-primary">
              Create Event
            </button>
          </form>
        </div>

        {newEventError ? <p className="booth-field-error">{newEventError}</p> : null}
      </section>

      <section className="booth-section">
        <div className="booth-section-header">
          <h2>Round Settings</h2>
          <span className="booth-pill">Solo Mode</span>
        </div>
        <p className="booth-muted">
          Changes apply to new rounds only. Active rounds keep their original snapshotted configuration.
        </p>

        {saveFeedback ? <div className="booth-success">{saveFeedback}</div> : null}

        <form className="booth-form" onSubmit={handleSettingsSubmit}>
          <div className="booth-form-grid">
            <label className="booth-field">
              <span>Event Name</span>
              <input
                type="text"
                className="booth-input"
                value={eventName}
                onChange={(event) => setEventName(event.target.value)}
              />
              {fieldErrors.eventName ? <span className="booth-field-error">{fieldErrors.eventName}</span> : null}
            </label>

            <label className="booth-field">
              <span>Difficulty</span>
              <select
                className="booth-input"
                value={difficulty}
                onChange={(event) => handleDifficultyChange(event.target.value as DifficultyLevel)}
              >
                {DIFFICULTIES.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </label>

            <label className="booth-field">
              <span>Round Duration (seconds)</span>
              <input
                type="number"
                className="booth-input"
                min={30}
                max={600}
                value={durationSeconds}
                onChange={(event) => setDurationSeconds(event.target.value)}
              />
              {fieldErrors.durationMs ? <span className="booth-field-error">{fieldErrors.durationMs}</span> : null}
            </label>

            <label className="booth-field">
              <span>Modules per Round</span>
              <input
                type="number"
                className="booth-input"
                min={1}
                max={6}
                value={moduleCount}
                onChange={(event) => setModuleCount(event.target.value)}
              />
              {fieldErrors.moduleCount ? <span className="booth-field-error">{fieldErrors.moduleCount}</span> : null}
            </label>

            <label className="booth-field">
              <span>Max Strikes</span>
              <input
                type="number"
                className="booth-input"
                min={1}
                max={10}
                value={maxStrikes}
                onChange={(event) => setMaxStrikes(event.target.value)}
              />
              {fieldErrors.maxStrikes ? <span className="booth-field-error">{fieldErrors.maxStrikes}</span> : null}
            </label>

            <label className="booth-field">
              <span>Strike Penalty (seconds)</span>
              <input
                type="number"
                className="booth-input"
                min={0}
                max={120}
                value={strikePenaltySeconds}
                onChange={(event) => setStrikePenaltySeconds(event.target.value)}
              />
              {fieldErrors.strikePenaltyMs ? (
                <span className="booth-field-error">{fieldErrors.strikePenaltyMs}</span>
              ) : null}
            </label>
          </div>

          <fieldset className="booth-fieldset">
            <legend>Active Modules (WIP Registry)</legend>
            <div className="booth-checkbox-group">
              {catalog.map((entry) => (
                <label key={entry.moduleType} className="booth-checkbox">
                  <input
                    type="checkbox"
                    checked={activeModuleTypes.includes(entry.moduleType)}
                    onChange={() => handleToggleModule(entry.moduleType)}
                  />
                  <span>{entry.label}</span>
                </label>
              ))}
            </div>
            {fieldErrors.activeModuleTypes ? (
              <span className="booth-field-error">{fieldErrors.activeModuleTypes}</span>
            ) : null}
          </fieldset>

          <div className="booth-actions">
            <button
              type="submit"
              className="booth-btn booth-btn-primary"
              disabled={saving || isClosedEvent}
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
          {isClosedEvent ? (
            <p className="booth-hint">
              Viewing archived event. Select the active event above to edit settings or manage live rounds.
            </p>
          ) : null}
        </form>
      </section>

      <section className="booth-section">
        <div className="booth-section-header">
          <h2>Round &amp; Event Controls</h2>
          <span className="booth-pill">
            Intake: {settings.acceptingSessions ? 'Accepting Players' : 'Paused'}
          </span>
        </div>

        <div className="booth-actions">
          <button
            type="button"
            className="booth-btn booth-btn-primary"
            disabled={isClosedEvent}
            onClick={() => void onStartRound()}
          >
            Start Demo Round
          </button>
          <button
            type="button"
            className="booth-btn"
            disabled={isClosedEvent}
            onClick={() => void onToggleAccepting()}
          >
            {settings.acceptingSessions ? 'Pause New Sessions' : 'Resume New Sessions'}
          </button>
          <button type="button" className="booth-btn" onClick={() => void onResetSpectator()}>
            Reset Spectator to Idle
          </button>
          {!confirmCloseEvent ? (
            <button
              type="button"
              className="booth-btn booth-btn-danger"
              disabled={isClosedEvent}
              onClick={() => setConfirmCloseEvent(true)}
            >
              Close / Reset Event
            </button>
          ) : null}
        </div>

        {confirmCloseEvent ? (
          <div className="booth-confirm-box" role="alertdialog" aria-label="Confirm closing event">
            <p>
              Close <strong>{settings.eventName}</strong>? Active rounds in this event will stop. Past leaderboard
              results and statistics remain archived.
            </p>
            <div className="booth-actions">
              <button type="button" className="booth-btn booth-btn-danger" onClick={() => void handleConfirmCloseEvent()}>
                Confirm Close Event
              </button>
              <button type="button" className="booth-btn" onClick={() => setConfirmCloseEvent(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        <h3>Active Sessions ({activeSessions.length})</h3>
        {activeSessions.length === 0 ? (
          <p className="booth-muted">No active rounds in this event.</p>
        ) : (
          <table className="booth-table">
            <thead>
              <tr>
                <th>Session</th>
                <th>Player</th>
                <th>Difficulty</th>
                <th>Progress</th>
                <th>Strikes</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {activeSessions.map((session) => (
                <tr key={session.sessionId}>
                  <td>
                    <code>{session.sessionId}</code>
                  </td>
                  <td>{session.playerName}</td>
                  <td>{session.difficulty}</td>
                  <td>
                    {session.solvedModules} / {session.totalModules}
                  </td>
                  <td>
                    {session.strikes} / {session.maxStrikes}
                  </td>
                  <td>
                    {confirmSessionId === session.sessionId ? (
                      <div className="booth-inline-actions">
                        <button
                          type="button"
                          className="booth-btn booth-btn-danger"
                          onClick={() => void handleConfirmResetSession(session.sessionId)}
                        >
                          Confirm Abort
                        </button>
                        <button
                          type="button"
                          className="booth-btn"
                          onClick={() => setConfirmSessionId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="booth-btn"
                        onClick={() => setConfirmSessionId(session.sessionId)}
                      >
                        Reset Session
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

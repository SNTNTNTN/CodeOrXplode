import { useEffect, useState, type FormEvent } from 'react';
import type {
  DraftEventSettings,
  EventSummary,
  ModuleCatalogEntry,
  SpectatorSessionSummary,
} from './booth-contract';
import {
  MAX_MODULE_COUNT,
  MIN_MODULE_COUNT,
  validateEventSettings,
  type ValidationErrors,
} from './settings-validation';

export interface EventSettingsPanelProps {
  readonly events: readonly EventSummary[];
  readonly settings: DraftEventSettings | null;
  readonly catalog: readonly ModuleCatalogEntry[];
  readonly activeSessions: readonly SpectatorSessionSummary[];
  readonly onSaveSettings: (patch: Omit<DraftEventSettings, 'eventId'>) => Promise<void>;
  readonly onStartRound: () => Promise<void>;
  readonly onToggleAccepting: () => Promise<void>;
  readonly onResetSession: (sessionId: string) => Promise<void>;
  readonly onResetSpectator: () => Promise<void>;
  readonly onCloseEvent: (eventId: string) => Promise<void>;
}

function haveSameModuleSelection(left: readonly string[], right: readonly string[]): boolean {
  const leftSorted = [...new Set(left)].sort();
  const rightSorted = [...new Set(right)].sort();
  if (leftSorted.length !== rightSorted.length) {
    return false;
  }
  return leftSorted.every((item, index) => item === rightSorted[index]);
}

export function EventSettingsPanel({
  events,
  settings,
  catalog,
  activeSessions,
  onSaveSettings,
  onStartRound,
  onToggleAccepting,
  onResetSession,
  onResetSpectator,
  onCloseEvent,
}: EventSettingsPanelProps) {
  const [eventName, setEventName] = useState('');
  const [durationSeconds, setDurationSeconds] = useState('90');
  const [moduleCount, setModuleCount] = useState('3');
  const [activeModuleTypes, setActiveModuleTypes] = useState<string[]>([]);
  const [maxStrikes, setMaxStrikes] = useState('3');
  const [strikePenaltySeconds, setStrikePenaltySeconds] = useState('15');
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmSessionId, setConfirmSessionId] = useState<string | null>(null);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [finishingEvent, setFinishingEvent] = useState(false);

  function syncFormFromSettings(source: DraftEventSettings) {
    setEventName(source.eventName);
    setDurationSeconds(String(Math.round(source.durationMs / 1000)));
    setModuleCount(String(source.moduleCount));
    setActiveModuleTypes([...source.activeModuleTypes]);
    setMaxStrikes(String(source.maxStrikes));
    setStrikePenaltySeconds(String(Math.round(source.strikePenaltyMs / 1000)));
    setFieldErrors({});
  }

  useEffect(() => {
    if (!settings) {
      return;
    }
    syncFormFromSettings(settings);
    setFinishModalOpen(false);
    setConfirmSessionId(null);
  }, [settings]);

  useEffect(() => {
    if (!finishModalOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !finishingEvent) {
        setFinishModalOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishModalOpen, finishingEvent]);

  if (!settings) {
    return (
      <section className="booth-section">
        <p className="booth-muted">Loading event settings...</p>
      </section>
    );
  }

  const activeSettings = settings;
  const selectedEvent = events.find((event) => event.eventId === activeSettings.eventId);
  const isClosedEvent = selectedEvent?.status === 'closed';

  const savedDurationSeconds = String(Math.round(activeSettings.durationMs / 1000));
  const savedModuleCount = String(activeSettings.moduleCount);
  const savedMaxStrikes = String(activeSettings.maxStrikes);
  const savedStrikePenaltySeconds = String(Math.round(activeSettings.strikePenaltyMs / 1000));

  const hasUnsavedChanges =
    !isClosedEvent &&
    (eventName !== activeSettings.eventName ||
      durationSeconds !== savedDurationSeconds ||
      moduleCount !== savedModuleCount ||
      maxStrikes !== savedMaxStrikes ||
      strikePenaltySeconds !== savedStrikePenaltySeconds ||
      !haveSameModuleSelection(activeModuleTypes, activeSettings.activeModuleTypes));

  const parsedModuleCount = Number(moduleCount);
  const enabledCatalogCount = catalog.filter((entry) => activeModuleTypes.includes(entry.moduleType)).length;
  const hasInsufficientModules =
    Number.isInteger(parsedModuleCount) &&
    parsedModuleCount >= MIN_MODULE_COUNT &&
    enabledCatalogCount < parsedModuleCount;

  function markFieldEdited() {
    if (saveFeedback) {
      setSaveFeedback(null);
    }
  }

  function handleToggleModule(moduleType: string) {
    markFieldEdited();
    setActiveModuleTypes((current) =>
      current.includes(moduleType)
        ? current.filter((item) => item !== moduleType)
        : [...current, moduleType],
    );
    setFieldErrors((current) => {
      if (!current.activeModuleTypes) {
        return current;
      }
      const next = { ...current };
      delete next.activeModuleTypes;
      return next;
    });
  }

  function handleDiscardChanges() {
    syncFormFromSettings(activeSettings);
    setSaveFeedback(null);
  }

  async function handleSettingsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveFeedback(null);

    const candidate: Omit<DraftEventSettings, 'eventId'> = {
      eventName: eventName.trim(),
      durationMs: Math.round(Number(durationSeconds) * 1000),
      difficulty: activeSettings.difficulty,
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

  async function handleConfirmFinishEvent() {
    try {
      setFinishingEvent(true);
      await onCloseEvent(activeSettings.eventId);
      setFinishModalOpen(false);
    } finally {
      setFinishingEvent(false);
    }
  }

  return (
    <div className="booth-stack">
      <section className="booth-section">
        <div className="booth-section-header">
          <h2>Round Settings</h2>
          <span className="booth-pill">Solo Mode</span>
        </div>
        <p className="booth-muted">
          Changes apply to new rounds only. Active rounds keep their original snapshotted configuration.
        </p>

        <form className="booth-form" onSubmit={handleSettingsSubmit}>
          <div className="booth-settings-grid">
            <label className="booth-field booth-field-wide">
              <span>Event Name</span>
              <input
                type="text"
                className="booth-input"
                value={eventName}
                disabled={isClosedEvent}
                onChange={(event) => {
                  markFieldEdited();
                  setEventName(event.target.value);
                }}
              />
              {fieldErrors.eventName ? <span className="booth-field-error">{fieldErrors.eventName}</span> : null}
            </label>

            <label className="booth-field">
              <span>Round Duration (seconds)</span>
              <input
                type="number"
                className="booth-input"
                min={30}
                max={600}
                value={durationSeconds}
                disabled={isClosedEvent}
                onChange={(event) => {
                  markFieldEdited();
                  setDurationSeconds(event.target.value);
                }}
              />
              {fieldErrors.durationMs ? <span className="booth-field-error">{fieldErrors.durationMs}</span> : null}
            </label>

            <label className="booth-field">
              <span>Modules per Round</span>
              <input
                type="number"
                className="booth-input"
                min={MIN_MODULE_COUNT}
                max={MAX_MODULE_COUNT}
                value={moduleCount}
                disabled={isClosedEvent}
                onChange={(event) => {
                  markFieldEdited();
                  setModuleCount(event.target.value);
                }}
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
                disabled={isClosedEvent}
                onChange={(event) => {
                  markFieldEdited();
                  setMaxStrikes(event.target.value);
                }}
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
                disabled={isClosedEvent}
                onChange={(event) => {
                  markFieldEdited();
                  setStrikePenaltySeconds(event.target.value);
                }}
              />
              {fieldErrors.strikePenaltyMs ? (
                <span className="booth-field-error">{fieldErrors.strikePenaltyMs}</span>
              ) : null}
            </label>
          </div>

          <div className="booth-fieldset" role="group" aria-labelledby="active-modules-heading">
            <div className="booth-fieldset-head">
              <span id="active-modules-heading" className="booth-fieldset-title">
                Active Modules
              </span>
              <span className={`booth-pill ${hasInsufficientModules ? 'booth-pill-warning' : ''}`}>
                {enabledCatalogCount} / {catalog.length} enabled
              </span>
            </div>

            <div className="booth-module-grid">
              {catalog.map((entry) => {
                const checked = activeModuleTypes.includes(entry.moduleType);
                return (
                  <label
                    key={entry.moduleType}
                    className={`booth-module-tile ${checked ? 'booth-module-tile-active' : ''} ${
                      isClosedEvent ? 'booth-module-tile-disabled' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isClosedEvent}
                      onChange={() => handleToggleModule(entry.moduleType)}
                    />
                    <span className="booth-module-tile-label">{entry.label}</span>
                  </label>
                );
              })}
            </div>

            {!isClosedEvent && hasInsufficientModules ? (
              <p className="booth-module-hint" role="status">
                Enable at least {parsedModuleCount} modules to match Modules per Round ({enabledCatalogCount} currently
                enabled).
              </p>
            ) : null}

            {fieldErrors.activeModuleTypes ? (
              <span className="booth-field-error">{fieldErrors.activeModuleTypes}</span>
            ) : null}
          </div>

          <div className={`booth-save-bar ${hasUnsavedChanges ? 'booth-save-bar-dirty' : ''}`}>
            <div className="booth-save-status">
              {isClosedEvent ? (
                <span className="booth-muted">
                  Viewing archived event. Select an active event above to edit settings.
                </span>
              ) : hasUnsavedChanges ? (
                <span className="booth-dirty-indicator" role="status">
                  <span className="booth-dirty-dot" aria-hidden="true" />
                  Unsaved changes
                </span>
              ) : saveFeedback ? (
                <span className="booth-save-feedback" role="status">
                  {saveFeedback}
                </span>
              ) : (
                <span className="booth-muted">All changes saved</span>
              )}
            </div>

            <div className="booth-inline-actions">
              {hasUnsavedChanges ? (
                <button
                  type="button"
                  className="booth-btn"
                  disabled={saving}
                  onClick={handleDiscardChanges}
                >
                  Discard
                </button>
              ) : null}
              <button
                type="submit"
                className="booth-btn booth-btn-primary"
                disabled={saving || isClosedEvent || !hasUnsavedChanges || hasInsufficientModules}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="booth-section">
        <div className="booth-section-header">
          <h2>Round &amp; Event Controls</h2>
          <span
            className={`booth-pill ${
              activeSettings.acceptingSessions ? 'booth-pill-live' : 'booth-pill-warning'
            }`}
          >
            Intake: {activeSettings.acceptingSessions ? 'Accepting Players' : 'Paused'}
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
            {activeSettings.acceptingSessions ? 'Pause New Sessions' : 'Resume New Sessions'}
          </button>
          <button type="button" className="booth-btn" onClick={() => void onResetSpectator()}>
            Reset Spectator to Idle
          </button>
        </div>

        <h3>Active Sessions ({activeSessions.length})</h3>
        {activeSessions.length === 0 ? (
          <p className="booth-muted">No active rounds in this event.</p>
        ) : (
          <div className="booth-table-wrap">
            <table className="booth-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Player</th>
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
                    <td className="booth-mono">
                      {session.solvedModules} / {session.totalModules}
                    </td>
                    <td className="booth-mono">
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
          </div>
        )}
      </section>

      <section className="booth-section booth-danger-section">
        <div className="booth-danger-row">
          <div className="booth-danger-copy">
            <h2>Finish Event</h2>
            <p className="booth-muted">
              {isClosedEvent ? (
                <>
                  <strong>{activeSettings.eventName}</strong> is already archived. Select an active event above to
                  manage or finish it.
                </>
              ) : (
                <>
                  Close and archive <strong>{activeSettings.eventName}</strong> when this session wraps up. Past
                  leaderboard results and statistics remain preserved, and any other active events stay open.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            className="booth-btn booth-btn-danger"
            disabled={isClosedEvent}
            onClick={() => setFinishModalOpen(true)}
          >
            Finish Event
          </button>
        </div>
      </section>

      {finishModalOpen ? (
        <div
          className="booth-modal-backdrop"
          role="presentation"
          onClick={() => {
            if (!finishingEvent) {
              setFinishModalOpen(false);
            }
          }}
        >
          <div
            className="booth-modal booth-modal-danger"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-event-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="booth-modal-header">
              <h2 id="finish-event-modal-title">Finish {activeSettings.eventName}?</h2>
            </div>
            <p className="booth-muted">
              This will close and archive <strong>{activeSettings.eventName}</strong> so it no longer accepts new
              rounds. Leaderboard rankings, statistics, and reward history stay archived, and any other concurrent
              active events will continue running.
            </p>
            <div className="booth-modal-actions">
              <button
                type="button"
                className="booth-btn"
                disabled={finishingEvent}
                onClick={() => setFinishModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="booth-btn booth-btn-danger-solid"
                disabled={finishingEvent}
                onClick={() => void handleConfirmFinishEvent()}
              >
                {finishingEvent ? 'Finishing...' : 'Finish Event'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { DraftEventSettings, EventSummary } from './booth-contract';
import { buildSpectatorEventPath } from './event-query';
import { validateNewEventName } from './settings-validation';

export interface EventSelectorBarProps {
  readonly events: readonly EventSummary[];
  readonly settings: DraftEventSettings | null;
  readonly onSelectEvent: (eventId: string) => Promise<void>;
  readonly onCreateEvent: (eventName: string) => Promise<void>;
}

export function EventSelectorBar({
  events,
  settings,
  onSelectEvent,
  onCreateEvent,
}: EventSelectorBarProps) {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newEventName, setNewEventName] = useState('');
  const [newEventError, setNewEventError] = useState<string | null>(null);
  const [creatingEvent, setCreatingEvent] = useState(false);

  const newEventInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (createModalOpen) {
      newEventInputRef.current?.focus();
    }
  }, [createModalOpen]);

  useEffect(() => {
    if (!createModalOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !creatingEvent) {
        setCreateModalOpen(false);
        setNewEventError(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [createModalOpen, creatingEvent]);

  if (!settings) {
    return null;
  }

  const activeEvents = events.filter((event) => event.status === 'active');
  const closedEvents = events.filter((event) => event.status === 'closed');
  const selectedEvent = events.find((event) => event.eventId === settings.eventId);
  const isClosedEvent = selectedEvent?.status === 'closed';

  function handleOpenCreateModal() {
    setNewEventName('');
    setNewEventError(null);
    setCreateModalOpen(true);
  }

  function handleCloseCreateModal() {
    if (creatingEvent) {
      return;
    }
    setCreateModalOpen(false);
    setNewEventError(null);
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

    try {
      setCreatingEvent(true);
      setNewEventError(null);
      await onCreateEvent(newEventName.trim());
      setNewEventName('');
      setCreateModalOpen(false);
    } catch (caught) {
      setNewEventError(caught instanceof Error ? caught.message : 'Failed to create event');
    } finally {
      setCreatingEvent(false);
    }
  }

  return (
    <>
      <section className="booth-section booth-event-bar-section">
        <div className="booth-section-header">
          <h2>Booth Events</h2>
          <span className="booth-pill">
            {activeEvents.length} ACTIVE • {closedEvents.length} ARCHIVED
          </span>
        </div>

        <div className="booth-event-switcher-row">
          <label className="booth-field booth-event-select-field">
            <span>Current Event</span>
            <select
              className="booth-input"
              value={settings.eventId}
              onChange={(event) => void onSelectEvent(event.target.value)}
            >
              {activeEvents.length > 0 ? (
                <optgroup label="Active Events">
                  {activeEvents.map((item) => (
                    <option key={item.eventId} value={item.eventId}>
                      {item.eventName} (active)
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {closedEvents.length > 0 ? (
                <optgroup label="Archived Events">
                  {closedEvents.map((item) => (
                    <option key={item.eventId} value={item.eventId}>
                      {item.eventName} (archived)
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>

          <button
            type="button"
            className="booth-btn booth-btn-primary booth-new-event-btn"
            onClick={handleOpenCreateModal}
          >
            + New Event
          </button>
        </div>

        <div className="booth-event-list">
          <div className="booth-event-row booth-event-row-current">
            <div className="booth-event-row-meta">
              <span className="booth-event-row-name">
                {selectedEvent?.eventName ?? settings.eventName}
              </span>
              <span className={`booth-pill ${isClosedEvent ? 'booth-pill-muted' : 'booth-pill-active'}`}>
                {isClosedEvent ? 'ARCHIVED' : 'ACTIVE'}
              </span>
            </div>
            <div className="booth-event-row-actions">
              {isClosedEvent ? (
                <button
                  type="button"
                  className="booth-btn"
                  disabled
                  title="Spectator mode is disabled for finished events"
                >
                  Open Spectator Mode
                </button>
              ) : (
                <a
                  className="booth-btn booth-btn-link"
                  href={buildSpectatorEventPath(settings.eventId)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open Spectator Mode
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {createModalOpen ? (
        <div
          className="booth-modal-backdrop"
          role="presentation"
          onClick={handleCloseCreateModal}
        >
          <div
            className="booth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-event-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="booth-modal-header">
              <h2 id="create-event-modal-title">Create New Event</h2>
            </div>
            <p className="booth-muted">
              Opens a new concurrent booth event while keeping existing active events running.
            </p>
            <form className="booth-form" onSubmit={handleCreateEventSubmit}>
              <label className="booth-field">
                <span>Event Name</span>
                <input
                  ref={newEventInputRef}
                  type="text"
                  className="booth-input"
                  placeholder="e.g. Day 2 Finals"
                  value={newEventName}
                  disabled={creatingEvent}
                  onChange={(event) => {
                    setNewEventName(event.target.value);
                    setNewEventError(null);
                  }}
                />
                {newEventError ? <span className="booth-field-error">{newEventError}</span> : null}
              </label>

              <div className="booth-modal-actions">
                <button
                  type="button"
                  className="booth-btn"
                  disabled={creatingEvent}
                  onClick={handleCloseCreateModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="booth-btn booth-btn-primary"
                  disabled={creatingEvent}
                >
                  {creatingEvent ? 'Creating...' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}

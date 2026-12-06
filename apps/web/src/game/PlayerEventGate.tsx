import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { EVENT_ID_PARAM, parseEventIdParam } from './player-paths.js';
import { PlayerShell } from './PlayerShell.js';
import './player-event.css';

const EVENT_CHECK_TIMEOUT_MS = 6_000;
const VERIFIED_EVENT_STORAGE_PREFIX = 'cox:verified-event:';

export interface ValidatedPlayerEvent {
  readonly eventId: string;
  readonly eventName: string;
  readonly status: 'active' | 'closed';
  readonly acceptingSessions: boolean;
}

export type InvalidEventReason = 'missing' | 'not-found' | 'closed' | 'paused' | 'unreachable';

interface EventScreenCopy {
  readonly badge: string;
  readonly tone: 'danger' | 'warning';
  readonly headline: string;
  readonly detail: (eventName?: string) => string;
}

const SCREEN_COPY: Readonly<Record<InvalidEventReason, EventScreenCopy>> = {
  missing: {
    badge: 'Invalid link',
    tone: 'danger',
    headline: 'Scan the event QR code',
    detail: () => 'This URL is not linked to an event. Scan the QR code on the booth display to join.',
  },
  'not-found': {
    badge: 'Event not found',
    tone: 'danger',
    headline: 'Invalid event link',
    detail: () => 'We could not find an event for this link. Scan the current QR code on the booth display.',
  },
  closed: {
    badge: 'Event finished',
    tone: 'danger',
    headline: 'This event has ended',
    detail: (eventName) =>
      `${eventName ?? 'This booth event'} is closed and no longer accepts new runs. Scan the QR code for an active event at the booth.`,
  },
  paused: {
    badge: 'Event paused',
    tone: 'warning',
    headline: 'Rounds are paused',
    detail: (eventName) =>
      `${eventName ?? 'This event'} is not accepting new rounds right now. Try again in a moment.`,
  },
  unreachable: {
    badge: 'Connection error',
    tone: 'warning',
    headline: 'Could not verify event',
    detail: () => 'Could not reach the booth server to verify this event link. Check your connection and try again.',
  },
};

function readCachedEvent(eventId: string): ValidatedPlayerEvent | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    const raw = window.sessionStorage.getItem(`${VERIFIED_EVENT_STORAGE_PREFIX}${eventId}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<ValidatedPlayerEvent>;
    if (
      parsed.eventId !== eventId ||
      typeof parsed.eventName !== 'string' ||
      (parsed.status !== 'active' && parsed.status !== 'closed') ||
      typeof parsed.acceptingSessions !== 'boolean'
    ) {
      return null;
    }
    return {
      eventId: parsed.eventId,
      eventName: parsed.eventName,
      status: parsed.status,
      acceptingSessions: parsed.acceptingSessions,
    };
  } catch {
    return null;
  }
}

function writeCachedEvent(event: ValidatedPlayerEvent): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    window.sessionStorage.setItem(`${VERIFIED_EVENT_STORAGE_PREFIX}${event.eventId}`, JSON.stringify(event));
  } catch {
    return;
  }
}

function clearCachedEvent(eventId: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    window.sessionStorage.removeItem(`${VERIFIED_EVENT_STORAGE_PREFIX}${eventId}`);
  } catch {
    return;
  }
}

export interface InvalidEventScreenProps {
  readonly reason: InvalidEventReason;
  readonly eventName?: string;
  readonly onRetry?: () => void;
}

export function InvalidEventScreen({ reason, eventName, onRetry }: InvalidEventScreenProps) {
  const copy = SCREEN_COPY[reason];
  const canRetry = onRetry !== undefined && (reason === 'paused' || reason === 'unreachable');

  return (
    <PlayerShell>
      <section className="player-section player-event-panel" role="alert" aria-labelledby="invalid-event-title">
        <span className="player-event-badge" data-tone={copy.tone}>
          {copy.badge}
        </span>
        <h1 id="invalid-event-title" className="player-event-headline">
          {copy.headline}
        </h1>
        <p className="player-event-copy">{copy.detail(eventName)}</p>
      </section>
      {canRetry ? (
        <div className="player-section player-event-actions">
          <button type="button" className="player-button" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : null}
    </PlayerShell>
  );
}

type GateState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'valid'; readonly event: ValidatedPlayerEvent }
  | { readonly kind: 'invalid'; readonly reason: InvalidEventReason; readonly eventName?: string };

export interface PlayerEventGateProps {
  readonly allowPaused?: boolean;
  readonly children: (event: ValidatedPlayerEvent) => ReactNode;
}

export function PlayerEventGate({ allowPaused = false, children }: PlayerEventGateProps) {
  const [searchParams] = useSearchParams();
  const rawEventId = searchParams.get(EVENT_ID_PARAM);
  const eventId = parseEventIdParam(rawEventId);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<GateState>(() =>
    eventId ? { kind: 'loading' } : { kind: 'invalid', reason: 'missing' },
  );

  useEffect(() => {
    if (!eventId) {
      setState({ kind: 'invalid', reason: 'missing' });
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EVENT_CHECK_TIMEOUT_MS);
    setState({ kind: 'loading' });

    fetch(`/api/events/${encodeURIComponent(eventId)}`, {
      method: 'GET',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (cancelled) {
          return;
        }
        if (response.status === 404 || response.status === 400) {
          clearCachedEvent(eventId);
          setState({ kind: 'invalid', reason: 'not-found' });
          return;
        }
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const payload = (await response.json()) as { event?: ValidatedPlayerEvent };
        const validated = payload.event;
        if (!validated) {
          clearCachedEvent(eventId);
          setState({ kind: 'invalid', reason: 'not-found' });
          return;
        }
        if (validated.status !== 'active') {
          clearCachedEvent(eventId);
          setState({ kind: 'invalid', reason: 'closed', eventName: validated.eventName });
          return;
        }
        writeCachedEvent(validated);
        if (!validated.acceptingSessions && !allowPaused) {
          setState({ kind: 'invalid', reason: 'paused', eventName: validated.eventName });
          return;
        }
        setState({ kind: 'valid', event: validated });
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        const cached = readCachedEvent(eventId);
        if (cached && cached.status === 'active') {
          setState({ kind: 'valid', event: cached });
          return;
        }
        setState({ kind: 'invalid', reason: 'unreachable' });
      })
      .finally(() => {
        clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [eventId, allowPaused, attempt]);

  if (state.kind === 'loading') {
    return (
      <PlayerShell>
        <p role="status" className="player-section player-label player-event-loading">
          Checking event…
        </p>
      </PlayerShell>
    );
  }

  if (state.kind === 'invalid') {
    return (
      <InvalidEventScreen
        reason={state.reason}
        eventName={state.eventName}
        onRetry={() => setAttempt((count) => count + 1)}
      />
    );
  }

  return <>{children(state.event)}</>;
}

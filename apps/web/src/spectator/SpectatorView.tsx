import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_MODULE_COUNT_BY_DIFFICULTY,
  DEFAULT_STRIKE_PENALTY_MS,
  buildLeaderboardEventPath,
  defaultBoothAdapter,
  readEventIdFromLocation,
  useDevNavToggle,
  writeEventIdToLocation,
  type BoothAdapter,
  type DifficultyLevel,
  type DraftEventSettings,
  type EventStats,
  type EventSummary,
  type LeaderboardEntry,
  type SpectatorModuleEvent,
  type SpectatorSessionSummary,
  type SpectatorSnapshot,
} from '../admin';
import { formatScoreSeconds } from '../leaderboard/leaderboard-ranking';
import { AnimatedBombVisual, type BombVisualMode } from './AnimatedBombVisual';
import { JoinQrCode } from './JoinQrCode';
import jetbrainsMonoWhite from './assets/jetbrains-mono-white.svg';
import {
  DEFAULT_STALE_THRESHOLD_MS,
  computeRemainingMs,
  computeServerOffsetMs,
  formatSpectatorTimer,
  formatSpectatorTimerWithCentiseconds,
  isSnapshotStale,
} from './spectator-clock';
import { PLAYER_PATHS } from '../game/player-paths';
import './spectator.css';

const LEADERBOARD_LIMIT = 5;
const DEFAULT_DURATION_MS = 90_000;
const STRIKE_FLASH_DURATION_MS = 2200;
const ATTRACT_CYCLE_MS = 6000;
const FEED_CYCLE_MS = 5000;
const CAUTION_THRESHOLD_MS = 60_000;
const CRITICAL_THRESHOLD_MS = 30_000;

function resolvePreviewEmpty(): boolean {
  if (import.meta.env.PROD || typeof window === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  const emptyParam = params.get('empty')?.trim().toLowerCase();
  const stateParam = params.get('state')?.trim().toLowerCase();
  return emptyParam === '1' || emptyParam === 'true' || stateParam === 'empty';
}

interface StrikeFlashState {
  readonly strikeNumber: number;
  readonly key: number;
}

interface AttractSlide {
  readonly label: string;
  readonly main: string;
  readonly suffix: string;
  readonly detail: string;
}

function formatModuleLabel(moduleType: string): string {
  return moduleType
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatPenaltySeconds(penaltyMs: number): string {
  return `+${Math.round(penaltyMs / 1000)}s`;
}

function formatRankNumber(rank: number): string {
  return String(rank).padStart(2, '0');
}

function buildTickerItems(
  snapshot: SpectatorSnapshot | null,
  entries: readonly LeaderboardEntry[],
): readonly string[] {
  const items: string[] = [];

  if (snapshot) {
    for (const event of snapshot.recentModuleEvents.slice(0, 4)) {
      items.push(event.summary);
    }

    for (const session of snapshot.activeSessions.slice(0, 3)) {
      const strikeText =
        session.strikes === 0
          ? 'clean run'
          : `${session.strikes} ${session.strikes === 1 ? 'strike' : 'strikes'}`;
      items.push(
        `Live: ${session.playerName} on Module ${Math.min(session.solvedModules + 1, session.totalModules)}/${session.totalModules} (${strikeText})`,
      );
    }
  }

  for (const entry of entries.slice(0, LEADERBOARD_LIMIT)) {
    if (entry.outcome === 'solved') {
      const strikeDetail =
        entry.strikes > 0
          ? `, ${entry.strikes} ${entry.strikes === 1 ? 'strike' : 'strikes'}`
          : '';
      items.push(`${entry.playerName} defused in ${formatScoreSeconds(entry.scoreMs)}${strikeDetail}`);
    } else {
      items.push(
        `${entry.playerName} exploded at ${entry.solvedModules}/${entry.totalModules} modules`,
      );
    }
  }

  if (items.length === 0) {
    return ['Scan the QR code to launch the first run'];
  }

  return items;
}

function buildAttractSlides(
  topRecord: LeaderboardEntry | null,
  stats: EventStats | null,
  durationMs: number,
  moduleCount: number,
  maxStrikes: number,
  strikePenaltyMs: number,
): readonly AttractSlide[] {
  const slides: AttractSlide[] = [];
  const configuredClock = formatSpectatorTimerWithCentiseconds(durationMs);

  if (topRecord) {
    const formatted = formatSpectatorTimerWithCentiseconds(topRecord.scoreMs);
    slides.push({
      label: `RECORD TO BEAT — ${topRecord.playerName.toUpperCase()}`,
      main: formatted.main,
      suffix: formatted.centiseconds,
      detail: 'Scan the QR code on the right to challenge the top time.',
    });
  } else {
    slides.push({
      label: 'TARGET PACE',
      main: configuredClock.main,
      suffix: configuredClock.centiseconds,
      detail: 'Be the first challenger to set today’s booth record.',
    });
  }

  if (stats && stats.totalRounds > 0) {
    const rate = Math.round(stats.successRate * 100);
    slides.push({
      label: 'TODAY’S DEFUSAL RATE',
      main: `${rate}%`,
      suffix: '',
      detail: `${stats.solvedRounds} defused out of ${stats.totalRounds} attempts so far.`,
    });
  }

  if (stats?.averageCompletionMs) {
    const average = formatSpectatorTimerWithCentiseconds(stats.averageCompletionMs);
    slides.push({
      label: 'AVERAGE DEFUSAL TIME',
      main: average.main,
      suffix: average.centiseconds,
      detail: `${moduleCount} modules · ${maxStrikes} strikes max · ${formatPenaltySeconds(strikePenaltyMs)} penalty per strike.`,
    });
  } else {
    slides.push({
      label: 'READY TO ARM',
      main: configuredClock.main,
      suffix: configuredClock.centiseconds,
      detail: 'Solo challenge on your phone · Win JetBrains Swag.',
    });
  }

  return slides;
}

function deriveBombMode(
  session: SpectatorSessionSummary | null,
  remainingMs: number,
  strikeFlashActive: boolean,
): BombVisualMode {
  if (!session) {
    return 'idle';
  }
  if (session.status === 'solved') {
    return 'solved';
  }
  if (session.status === 'failed') {
    return 'failed';
  }
  if (session.status === 'waiting') {
    return 'idle';
  }
  if (strikeFlashActive || remainingMs <= CRITICAL_THRESHOLD_MS) {
    return 'critical';
  }
  if (remainingMs <= CAUTION_THRESHOLD_MS || session.strikes > 0) {
    return 'caution';
  }
  return 'playing';
}

function formatEventStatusLine(event: SpectatorModuleEvent): {
  readonly tone: 'solved' | 'miss' | 'hit';
  readonly verb: string;
  readonly subject: string;
} {
  const moduleName = formatModuleLabel(event.moduleType);
  if (event.outcome === 'solved') {
    return { tone: 'solved', verb: 'CLEARED', subject: moduleName };
  }
  if (event.outcome === 'miss') {
    return { tone: 'miss', verb: 'STRIKE', subject: moduleName };
  }
  return { tone: 'hit', verb: 'HIT', subject: moduleName };
}

export interface SpectatorViewProps {
  readonly adapter?: BoothAdapter;
  readonly initialSnapshot?: SpectatorSnapshot;
  readonly initialEntries?: readonly LeaderboardEntry[];
  readonly initialDifficulty?: DifficultyLevel;
  readonly initialEventId?: string;
}

export function SpectatorView({
  adapter = defaultBoothAdapter,
  initialSnapshot,
  initialEntries,
  initialDifficulty,
  initialEventId,
}: SpectatorViewProps) {
  const [selectedEventId, setSelectedEventId] = useState<string | undefined>(
    () => initialEventId ?? readEventIdFromLocation(),
  );
  const [events, setEvents] = useState<readonly EventSummary[]>([]);
  const [snapshot, setSnapshot] = useState<SpectatorSnapshot | null>(initialSnapshot ?? null);
  const [eventSettings, setEventSettings] = useState<DraftEventSettings | null>(null);
  const [entries, setEntries] = useState<readonly LeaderboardEntry[]>(initialEntries ?? []);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [loadingBoard, setLoadingBoard] = useState(initialEntries === undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastReceivedAtMs, setLastReceivedAtMs] = useState<number | null>(
    initialSnapshot ? Date.now() : null,
  );
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(() =>
    initialSnapshot ? computeServerOffsetMs(initialSnapshot.serverTimeMs, Date.now()) : 0,
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [attractIndex, setAttractIndex] = useState<number>(0);
  const [feedIndex, setFeedIndex] = useState<number>(0);
  const [showDevNav] = useDevNavToggle(false);
  const [strikeFlash, setStrikeFlash] = useState<StrikeFlashState | null>(null);

  const lastStrikeTrackerRef = useRef<{ sessionId: string; strikes: number } | null>(null);
  const lastMissEventIdRef = useRef<string | null>(null);
  const strikeKeyRef = useRef<number>(0);

  const activeDifficulty: DifficultyLevel = initialDifficulty ?? eventSettings?.difficulty ?? 'easy';

  const loadEvents = useCallback(async () => {
    try {
      const result = await adapter.listPublicEvents();
      setEvents(result.events);
    } catch {
      return;
    }
  }, [adapter]);

  const loadSettings = useCallback(
    async (targetEventId?: string) => {
      try {
        const nextSettings = await adapter.getSettings(targetEventId);
        setEventSettings(nextSettings);
      } catch {
        return;
      }
    },
    [adapter],
  );

  const loadLeaderboard = useCallback(
    async (targetDifficulty: DifficultyLevel, targetEventId: string | undefined, showSpinner: boolean) => {
      if (showSpinner) {
        setLoadingBoard(true);
      }
      try {
        const rows = await adapter.getLeaderboard({
          eventId: targetEventId,
          difficulty: targetDifficulty,
          limit: LEADERBOARD_LIMIT,
        });
        setEntries(rows);
      } catch (error: unknown) {
        setErrorMessage(error instanceof Error ? error.message : 'Unable to reach booth server');
      } finally {
        setLoadingBoard(false);
      }
    },
    [adapter],
  );

  const loadStats = useCallback(
    async (targetEventId?: string) => {
      try {
        const nextStats = await adapter.getEventStats(targetEventId);
        setStats(nextStats);
      } catch {
        setStats(null);
      }
    },
    [adapter],
  );

  const handleSelectEvent = useCallback((nextEventId: string) => {
    setSelectedEventId(nextEventId);
    setEventSettings(null);
    setSnapshot(null);
    setStats(null);
    writeEventIdToLocation(nextEventId);
  }, []);

  useEffect(() => {
    let active = true;

    const applySnapshot = (next: SpectatorSnapshot) => {
      const clientNow = Date.now();
      setSnapshot(next);
      setLastReceivedAtMs(clientNow);
      setServerOffsetMs(computeServerOffsetMs(next.serverTimeMs, clientNow));
      setNowMs(clientNow);
      setErrorMessage(null);
    };

    adapter
      .getSpectatorSnapshot(undefined, selectedEventId)
      .then((next) => {
        if (active) {
          applySnapshot(next);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to reach booth server');
        }
      });

    void loadEvents();
    void loadSettings(selectedEventId);
    void loadLeaderboard(activeDifficulty, selectedEventId, initialEntries === undefined);
    void loadStats(selectedEventId);

    const unsubscribe = adapter.subscribeSpectator((next) => {
      if (active) {
        applySnapshot(next);
        void loadEvents();
        void loadSettings(selectedEventId);
        void loadLeaderboard(activeDifficulty, selectedEventId, false);
        void loadStats(selectedEventId);
      }
    }, selectedEventId);

    return () => {
      active = false;
      unsubscribe();
    };
  }, [
    adapter,
    activeDifficulty,
    initialEntries,
    loadEvents,
    loadLeaderboard,
    loadSettings,
    loadStats,
    selectedEventId,
  ]);

  const previewEmpty = useMemo(
    () => !import.meta.env.PROD && adapter.isMock && resolvePreviewEmpty(),
    [adapter.isMock],
  );
  const effectiveSnapshot = useMemo<SpectatorSnapshot | null>(() => {
    if (import.meta.env.PROD || !previewEmpty) {
      return snapshot;
    }
    if (!snapshot) {
      return null;
    }
    return {
      ...snapshot,
      activeSessions: [],
      featuredSession: null,
      recentModuleEvents: [],
      topRecord: null,
    };
  }, [previewEmpty, snapshot]);
  const effectiveEntries = !import.meta.env.PROD && previewEmpty ? [] : entries;
  const effectiveStats = !import.meta.env.PROD && previewEmpty ? null : stats;

  const featuredSession =
    effectiveSnapshot?.featuredSession ?? effectiveSnapshot?.activeSessions[0] ?? null;
  const isPlaying = featuredSession?.status === 'playing';

  useEffect(() => {
    if (!featuredSession) {
      lastStrikeTrackerRef.current = null;
      return;
    }

    const previous = lastStrikeTrackerRef.current;
    const strikesIncreased =
      previous !== null &&
      previous.sessionId === featuredSession.sessionId &&
      featuredSession.strikes > previous.strikes;

    lastStrikeTrackerRef.current = {
      sessionId: featuredSession.sessionId,
      strikes: featuredSession.strikes,
    };

    const latestEvent = effectiveSnapshot?.recentModuleEvents[0];
    const newMissEvent =
      latestEvent?.outcome === 'miss' &&
      lastMissEventIdRef.current !== null &&
      latestEvent.eventId !== lastMissEventIdRef.current;

    if (latestEvent) {
      lastMissEventIdRef.current = latestEvent.eventId;
    }

    if (strikesIncreased || newMissEvent) {
      strikeKeyRef.current += 1;
      setStrikeFlash({
        strikeNumber: Math.max(1, featuredSession.strikes),
        key: strikeKeyRef.current,
      });
    }
  }, [featuredSession, effectiveSnapshot?.recentModuleEvents]);

  useEffect(() => {
    if (!strikeFlash) {
      return undefined;
    }
    const timeoutHandle = window.setTimeout(() => {
      setStrikeFlash(null);
    }, STRIKE_FLASH_DURATION_MS);

    return () => {
      window.clearTimeout(timeoutHandle);
    };
  }, [strikeFlash]);

  useEffect(() => {
    if (!isPlaying) {
      const intervalHandle = window.setInterval(() => {
        setNowMs(Date.now());
      }, 1000);
      return () => {
        window.clearInterval(intervalHandle);
      };
    }

    let frameId = 0;
    let lastTick = 0;

    const tick = (timestamp: number) => {
      if (timestamp - lastTick >= 33) {
        lastTick = timestamp;
        setNowMs(Date.now());
      }
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [isPlaying]);

  useEffect(() => {
    if (isPlaying) {
      return undefined;
    }
    const handle = window.setInterval(() => {
      setAttractIndex((current) => current + 1);
    }, ATTRACT_CYCLE_MS);
    return () => {
      window.clearInterval(handle);
    };
  }, [isPlaying]);

  useEffect(() => {
    const handle = window.setInterval(() => {
      setFeedIndex((current) => current + 1);
    }, FEED_CYCLE_MS);
    return () => {
      window.clearInterval(handle);
    };
  }, []);

  const isStale =
    effectiveSnapshot !== null &&
    (effectiveSnapshot.connectionState !== 'live' ||
      (!adapter.isMock &&
        lastReceivedAtMs !== null &&
        isSnapshotStale(lastReceivedAtMs, nowMs, DEFAULT_STALE_THRESHOLD_MS)));

  const displayedEventId =
    selectedEventId ?? eventSettings?.eventId ?? snapshot?.eventId ?? events[0]?.eventId ?? '';
  const selectedEventSummary = events.find((item) => item.eventId === displayedEventId) ?? null;
  const isEventClosed = selectedEventSummary?.status === 'closed';
  const displayedEventName =
    eventSettings?.eventName ?? selectedEventSummary?.eventName ?? snapshot?.eventName ?? 'Code or Explode';

  const statusLabel = isEventClosed
    ? 'FINISHED'
    : errorMessage
      ? 'OFFLINE'
      : isStale
        ? effectiveSnapshot?.connectionState === 'offline'
          ? 'OFFLINE'
          : 'STALE'
        : 'LIVE';

  const activePlayerCount = effectiveSnapshot?.activeSessions.length ?? 0;
  const joinPath = effectiveSnapshot?.joinPath ?? PLAYER_PATHS.start;

  const remainingMs = featuredSession
    ? computeRemainingMs(featuredSession.deadlineAtMs, nowMs, serverOffsetMs)
    : 0;

  const configuredDurationMs = eventSettings?.durationMs ?? DEFAULT_DURATION_MS;
  const configuredStrikePenaltyMs = eventSettings?.strikePenaltyMs ?? DEFAULT_STRIKE_PENALTY_MS;
  const configuredMaxStrikes = eventSettings?.maxStrikes ?? 3;
  const targetModuleCount =
    eventSettings?.moduleCount ?? DEFAULT_MODULE_COUNT_BY_DIFFICULTY[activeDifficulty];
  const durationSeconds = Math.round(configuredDurationMs / 1000);
  const targetPace = formatSpectatorTimerWithCentiseconds(configuredDurationMs);
  const bombMode: BombVisualMode = isEventClosed
    ? 'idle'
    : deriveBombMode(featuredSession, remainingMs, strikeFlash !== null);
  const liveTimerParts = formatSpectatorTimerWithCentiseconds(remainingMs);
  const topRecord =
    effectiveSnapshot?.topRecord ??
    effectiveEntries.find((entry) => entry.outcome === 'solved') ??
    null;
  const cubeTimerText = isEventClosed
    ? topRecord
      ? formatSpectatorTimer(topRecord.scoreMs)
      : 'ENDED'
    : isPlaying
      ? formatSpectatorTimer(remainingMs)
      : featuredSession?.status === 'solved'
        ? 'SAFE'
        : featuredSession?.status === 'failed'
          ? '00:00'
          : effectiveSnapshot?.topRecord
            ? formatSpectatorTimer(effectiveSnapshot.topRecord.scoreMs)
            : targetPace.main;

  const hasAnyCompletedRuns =
    (effectiveStats !== null && effectiveStats.totalRounds > 0) ||
    topRecord !== null ||
    effectiveEntries.length > 0;
  const isPreFirstRun =
    !isEventClosed &&
    !isPlaying &&
    featuredSession?.status !== 'solved' &&
    featuredSession?.status !== 'failed' &&
    activePlayerCount === 0 &&
    !hasAnyCompletedRuns;
  const attractSlides = useMemo(
    () =>
      buildAttractSlides(
        topRecord,
        effectiveStats,
        configuredDurationMs,
        targetModuleCount,
        configuredMaxStrikes,
        configuredStrikePenaltyMs,
      ),
    [
      topRecord,
      effectiveStats,
      configuredDurationMs,
      targetModuleCount,
      configuredMaxStrikes,
      configuredStrikePenaltyMs,
    ],
  );
  const activeAttractSlide = attractSlides[attractIndex % attractSlides.length]!;
  const tickerItems = useMemo(
    () => buildTickerItems(effectiveSnapshot, effectiveEntries),
    [effectiveSnapshot, effectiveEntries],
  );
  const activeFeedItem = tickerItems[feedIndex % tickerItems.length]!;
  const latestModuleEvent = effectiveSnapshot?.recentModuleEvents[0] ?? null;
  const defusalRatePercent =
    effectiveStats &&
    effectiveStats.totalRounds > 0 &&
    Number.isFinite(effectiveStats.successRate)
      ? Math.round(effectiveStats.successRate * 100)
      : null;
  const visibleEntries = effectiveEntries.slice(0, LEADERBOARD_LIMIT);

  return (
    <div
      className={`spectator-shell spectator-mode-${bombMode} ${
        showDevNav ? 'spectator-shell-with-nav' : ''
      } ${strikeFlash ? 'spectator-strike-vignette-active' : ''}`}
    >
      <div className="spectator-vignette" aria-hidden="true" />
      <div className="jb-spectrum-bar" />

      <header className="spectator-topbar">
        <div className="spectator-brand">
          <img src={jetbrainsMonoWhite} alt="JetBrains" className="spectator-logo" />
          <span className="spectator-rule-v" aria-hidden="true" />
          {events.length > 0 ? (
            <select
              className="spectator-event-select"
              aria-label="Select event"
              value={displayedEventId}
              onChange={(event) => handleSelectEvent(event.target.value)}
            >
              {events.map((item) => (
                <option key={item.eventId} value={item.eventId}>
                  {item.status === 'closed' ? `${item.eventName} (archived)` : item.eventName}
                </option>
              ))}
            </select>
          ) : (
            <span className="spectator-title">{displayedEventName}</span>
          )}
        </div>

        <div className="spectator-topbar-meta">
          <span
            className={`spectator-live-indicator ${
              isEventClosed ? 'is-closed' : errorMessage || isStale ? 'is-degraded' : 'is-live'
            }`}
          >
            <span className="spectator-live-dot" aria-hidden="true" />
            <span>{statusLabel}</span>
          </span>
          {!isEventClosed ? (
            <>
              <span className="spectator-rule-v" aria-hidden="true" />
              <span className="spectator-top-stat">
                <strong>{activePlayerCount}</strong>
                <span className="spectator-top-stat-label">PLAYING NOW</span>
              </span>
            </>
          ) : null}
          {defusalRatePercent !== null ? (
            <>
              <span className="spectator-rule-v" aria-hidden="true" />
              <span className="spectator-top-stat">
                <strong>{defusalRatePercent}%</strong>
                <span className="spectator-top-stat-label">DEFUSAL RATE</span>
              </span>
            </>
          ) : null}
        </div>
      </header>

      {errorMessage ? (
        <div className="spectator-alert-banner" role="alert">
          Disconnected — {errorMessage}
        </div>
      ) : isStale && effectiveSnapshot && !isEventClosed ? (
        <div className="spectator-alert-banner" role="status">
          Display is {statusLabel} — showing last known standings
        </div>
      ) : null}

      <div className="spectator-workspace">
        <section className="spectator-stage" aria-label="Live booth stage">
          <div className="spectator-stage-head">
            <h1 className="spectator-headline">
              {isEventClosed ? 'THIS EVENT HAS FINISHED' : 'CAN YOU DEFUSE THE BOMB?'}
            </h1>
            <p className="spectator-subheadline">
              {isEventClosed
                ? `${displayedEventName} has ended · Submissions and new runs are closed`
                : `Beat the clock on your phone · ${durationSeconds}s challenge · Win JetBrains Swag`}
            </p>
          </div>

          <div className="spectator-stage-body">
            <div className="spectator-scoreboard">
              {isEventClosed ? (
                <div className="spectator-outcome-block">
                  <span className="spectator-clock-kicker">EVENT CLOSED</span>
                  <div className="spectator-outcome-word spectator-outcome-word-closed">
                    FINISHED
                  </div>
                  <p className="spectator-outcome-detail">
                    {topRecord
                      ? `Winning time: ${topRecord.playerName} (${formatScoreSeconds(topRecord.scoreMs)}).`
                      : 'This booth event has concluded and no longer accepts new players.'}
                  </p>
                </div>
              ) : isPlaying && featuredSession ? (
                <>
                  <div className="spectator-clock-block">
                    <span className="spectator-clock-kicker">TIME REMAINING</span>
                    <div className="spectator-clock-digits" aria-live="off">
                      <span className="spectator-clock-main">{liveTimerParts.main}</span>
                      <span className="spectator-clock-centi">{liveTimerParts.centiseconds}</span>
                    </div>
                  </div>

                  <div className="spectator-session-details">
                    <div className="spectator-session-row">
                      <span className="spectator-session-player">{featuredSession.playerName}</span>
                      <span className="spectator-session-progress">
                        MODULE {featuredSession.solvedModules} / {featuredSession.totalModules}
                      </span>
                    </div>

                    <div
                      className="spectator-progress-bar"
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(1, featuredSession.totalModules)}, 1fr)`,
                      }}
                    >
                      {Array.from(
                        { length: Math.max(1, featuredSession.totalModules) },
                        (_, index) => (
                          <span
                            key={index}
                            className={`spectator-progress-segment ${
                              index < featuredSession.solvedModules ? 'is-solved' : ''
                            }`}
                          />
                        ),
                      )}
                    </div>

                    <div className="spectator-strike-line">
                      <div className="spectator-strike-marks">
                        <span className="spectator-strike-heading">STRIKES</span>
                        <div className="spectator-strike-dots">
                          {Array.from(
                            { length: Math.max(1, featuredSession.maxStrikes) },
                            (_, index) => (
                              <span
                                key={index}
                                className={`spectator-strike-dot ${
                                  index < featuredSession.strikes ? 'is-hit' : ''
                                }`}
                              />
                            ),
                          )}
                        </div>
                      </div>

                      {featuredSession.strikes > 0 ? (
                        <span className="spectator-penalty-note">
                          {formatPenaltySeconds(featuredSession.strikes * configuredStrikePenaltyMs)}{' '}
                          PENALTY
                        </span>
                      ) : (
                        <span className="spectator-clean-note">CLEAN RUN</span>
                      )}
                    </div>
                  </div>

                  {strikeFlash ? (
                    <div
                      key={strikeFlash.key}
                      className="spectator-strike-banner"
                      role="status"
                    >
                      STRIKE {strikeFlash.strikeNumber} —{' '}
                      {formatPenaltySeconds(configuredStrikePenaltyMs)} PENALTY
                    </div>
                  ) : latestModuleEvent ? (
                    (() => {
                      const info = formatEventStatusLine(latestModuleEvent);
                      return (
                        <div
                          key={latestModuleEvent.eventId}
                          className={`spectator-event-line spectator-event-line-${info.tone}`}
                        >
                          <span className="spectator-event-verb">{info.verb}</span>
                          <span className="spectator-event-subject">{info.subject}</span>
                        </div>
                      );
                    })()
                  ) : null}
                </>
              ) : featuredSession?.status === 'solved' ? (
                <div className="spectator-outcome-block">
                  <span className="spectator-clock-kicker">ROUND CLEARED</span>
                  <div className="spectator-outcome-word">DEFUSED</div>
                  <p className="spectator-outcome-detail">
                    {featuredSession.playerName} cleared all {featuredSession.totalModules} modules.
                  </p>
                </div>
              ) : featuredSession?.status === 'failed' ? (
                <div className="spectator-outcome-block">
                  <span className="spectator-clock-kicker">ROUND OVER</span>
                  <div className="spectator-outcome-word">DETONATED</div>
                  <p className="spectator-outcome-detail">
                    {featuredSession.playerName} reached {featuredSession.solvedModules} of{' '}
                    {featuredSession.totalModules} modules.
                  </p>
                </div>
              ) : isPreFirstRun ? (
                <>
                  <div className="spectator-clock-block">
                    <span className="spectator-clock-kicker">TARGET PACE</span>
                    <div className="spectator-clock-digits" aria-live="off">
                      <span className="spectator-clock-main">{targetPace.main}</span>
                      <span className="spectator-clock-centi">{targetPace.centiseconds}</span>
                    </div>
                  </div>

                  <div className="spectator-session-details">
                    <div className="spectator-session-row">
                      <span className="spectator-session-player spectator-pre-run-title">
                        BE THE FIRST TO DEFUSE
                      </span>
                    </div>

                    <div
                      className="spectator-progress-bar"
                      style={{
                        gridTemplateColumns: `repeat(${targetModuleCount}, 1fr)`,
                      }}
                    >
                      {Array.from({ length: targetModuleCount }, (_, index) => (
                        <span key={index} className="spectator-progress-segment" />
                      ))}
                    </div>

                    <div className="spectator-strike-line">
                      <span className="spectator-rules-hint">
                        {targetModuleCount} MODULES · {configuredMaxStrikes} STRIKES MAX
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div key={attractIndex} className="spectator-attract-block">
                  <span className="spectator-clock-kicker">{activeAttractSlide.label}</span>
                  <div className="spectator-clock-digits">
                    <span className="spectator-clock-main">{activeAttractSlide.main}</span>
                    {activeAttractSlide.suffix ? (
                      <span className="spectator-clock-centi">{activeAttractSlide.suffix}</span>
                    ) : null}
                  </div>
                  <p className="spectator-outcome-detail">{activeAttractSlide.detail}</p>
                </div>
              )}
            </div>

            <div className="spectator-bomb-zone">
              <AnimatedBombVisual
                mode={bombMode}
                strikes={isEventClosed ? 0 : featuredSession?.strikes ?? 0}
                maxStrikes={featuredSession?.maxStrikes ?? configuredMaxStrikes}
                solvedModules={isEventClosed ? 0 : featuredSession?.solvedModules ?? 2}
                totalModules={featuredSession?.totalModules ?? targetModuleCount}
                timerText={cubeTimerText}
                activeCount={isEventClosed ? 0 : activePlayerCount}
                shakeKey={isEventClosed ? 0 : strikeFlash?.key ?? 0}
                latestShot={isEventClosed ? undefined : latestModuleEvent?.publicShot}
              />
            </div>
          </div>
        </section>

        <aside className="spectator-sidebar" aria-label="Leaderboard and QR join code">
          <div className="spectator-board">
            <div className="spectator-board-head">
              <h2 className="spectator-board-title">TOP DEFUSALS</h2>
            </div>

            {visibleEntries.length === 0 ? (
              <ol
                className="spectator-rank-list"
                aria-label={loadingBoard ? 'Loading standings' : 'Leaderboard slots'}
              >
                {Array.from({ length: LEADERBOARD_LIMIT }, (_, index) => {
                  const slotNumber = index + 1;
                  const isFirstSlot = slotNumber === 1;
                  return (
                    <li
                      key={`slot-${slotNumber}`}
                      className={`spectator-rank-row spectator-rank-placeholder ${
                        isFirstSlot && !isEventClosed ? 'spectator-rank-placeholder-first' : ''
                      }`}
                    >
                      <span className="spectator-rank-num">{formatRankNumber(slotNumber)}</span>
                      <div className="spectator-rank-identity">
                        <span className="spectator-rank-name">
                          {isFirstSlot
                            ? isEventClosed
                              ? 'NO COMPLETED RUNS'
                              : 'OPEN — CLAIM #1'
                            : '—'}
                        </span>
                      </div>
                      <span className="spectator-rank-time">—</span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <ol className="spectator-rank-list">
                {visibleEntries.map((entry) => (
                  <li
                    key={entry.resultId}
                    className={`spectator-rank-row ${
                      entry.rank === 1 && entry.outcome === 'solved' ? 'spectator-rank-first' : ''
                    } ${entry.outcome === 'failed' ? 'spectator-rank-failed' : ''}`}
                  >
                    <span className="spectator-rank-num">
                      {entry.outcome === 'solved' ? formatRankNumber(entry.rank) : '—'}
                    </span>
                    <div className="spectator-rank-identity">
                      <span className="spectator-rank-name">{entry.playerName}</span>
                      <span className="spectator-rank-meta">
                        {entry.outcome === 'solved'
                          ? entry.strikes === 0
                            ? 'Clean'
                            : `${entry.strikes} ${entry.strikes === 1 ? 'strike' : 'strikes'}`
                          : `${entry.solvedModules}/${entry.totalModules} modules`}
                      </span>
                    </div>
                    <span className="spectator-rank-time">
                      {entry.outcome === 'solved' ? formatScoreSeconds(entry.scoreMs) : 'EXPLODED'}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="spectator-qr-zone">
            {isEventClosed ? (
              <div className="spectator-closed-card">
                <span className="spectator-closed-badge">EVENT FINISHED</span>
                <p className="spectator-closed-copy">
                  This booth event has ended and no longer accepts new runs.
                </p>
                {displayedEventId ? (
                  <a
                    className="spectator-closed-link"
                    href={buildLeaderboardEventPath(displayedEventId)}
                  >
                    View Leaderboard
                  </a>
                ) : null}
              </div>
            ) : (
              <JoinQrCode joinPath={joinPath} variant="sidebar" />
            )}
          </div>
        </aside>
      </div>

      <footer className="spectator-ticker" aria-label="Live booth activity">
        <div className="spectator-ticker-label">
          <span className="spectator-ticker-square" aria-hidden="true" />
          <span>LATEST</span>
        </div>

        <div className="spectator-feed-line">
          <span
            key={isEventClosed ? `closed-${displayedEventId}` : `${feedIndex % tickerItems.length}-${activeFeedItem}`}
            className="spectator-feed-text"
          >
            {isEventClosed
              ? `${displayedEventName} has finished — new runs are closed`
              : activeFeedItem}
          </span>
        </div>

        <div className="spectator-record-anchor">
          <span className="spectator-record-anchor-label">RECORD</span>
          <strong className={`spectator-record-anchor-time ${!topRecord ? 'is-open' : ''}`}>
            {topRecord ? formatScoreSeconds(topRecord.scoreMs) : isEventClosed ? 'NONE' : 'OPEN'}
          </strong>
          {topRecord ? (
            <span className="spectator-record-anchor-holder">{topRecord.playerName}</span>
          ) : null}
        </div>
      </footer>
    </div>
  );
}

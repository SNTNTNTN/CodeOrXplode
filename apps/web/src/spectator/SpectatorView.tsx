import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_STRIKE_PENALTY_MS,
  defaultBoothAdapter,
  type BoothAdapter,
  type DifficultyLevel,
  type EventStats,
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
import './spectator.css';

const DIFFICULTIES: readonly DifficultyLevel[] = ['easy', 'normal', 'hard'];
const LEADERBOARD_LIMIT = 5;
const STRIKE_FLASH_DURATION_MS = 2200;
const ATTRACT_CYCLE_MS = 6000;
const FEED_CYCLE_MS = 5000;
const CAUTION_THRESHOLD_MS = 60_000;
const CRITICAL_THRESHOLD_MS = 30_000;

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
    return [
      'Scan the QR code to launch a solo defusal run on your phone',
      'Clear every module before time runs out to win JetBrains Swag',
    ];
  }

  return items;
}

function buildAttractSlides(
  topRecord: LeaderboardEntry | null,
  stats: EventStats | null,
): readonly AttractSlide[] {
  const slides: AttractSlide[] = [];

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
      main: '01:30',
      suffix: '.00',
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
      detail: '4 modules · 3 strikes max · +15s penalty per strike.',
    });
  } else {
    slides.push({
      label: 'READY TO ARM',
      main: '01:30',
      suffix: '.00',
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
}

export function SpectatorView({
  adapter = defaultBoothAdapter,
  initialSnapshot,
  initialEntries,
  initialDifficulty = 'normal',
}: SpectatorViewProps) {
  const [snapshot, setSnapshot] = useState<SpectatorSnapshot | null>(initialSnapshot ?? null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty);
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
  const [showDevNav, setShowDevNav] = useState<boolean>(false);
  const [strikeFlash, setStrikeFlash] = useState<StrikeFlashState | null>(null);

  const lastStrikeTrackerRef = useRef<{ sessionId: string; strikes: number } | null>(null);
  const lastMissEventIdRef = useRef<string | null>(null);
  const strikeKeyRef = useRef<number>(0);

  const loadLeaderboard = useCallback(
    async (targetDifficulty: DifficultyLevel, showSpinner: boolean) => {
      if (showSpinner) {
        setLoadingBoard(true);
      }
      try {
        const rows = await adapter.getLeaderboard({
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

  const loadStats = useCallback(async () => {
    try {
      const nextStats = await adapter.getEventStats();
      setStats(nextStats);
    } catch {
      setStats(null);
    }
  }, [adapter]);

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
      .getSpectatorSnapshot()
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

    void loadLeaderboard(difficulty, initialEntries === undefined);
    void loadStats();

    const unsubscribe = adapter.subscribeSpectator((next) => {
      if (active) {
        applySnapshot(next);
        void loadLeaderboard(difficulty, false);
        void loadStats();
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, difficulty, initialEntries, loadLeaderboard, loadStats]);

  const featuredSession = snapshot?.featuredSession ?? snapshot?.activeSessions[0] ?? null;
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

    const latestEvent = snapshot?.recentModuleEvents[0];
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
  }, [featuredSession, snapshot?.recentModuleEvents]);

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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key.toLowerCase() === 'n') {
        setShowDevNav((current) => !current);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isStale =
    snapshot !== null &&
    (snapshot.connectionState !== 'live' ||
      (!adapter.isMock &&
        lastReceivedAtMs !== null &&
        isSnapshotStale(lastReceivedAtMs, nowMs, DEFAULT_STALE_THRESHOLD_MS)));

  const statusLabel = errorMessage
    ? 'OFFLINE'
    : isStale
      ? snapshot?.connectionState === 'offline'
        ? 'OFFLINE'
        : 'STALE'
      : 'LIVE';

  const activePlayerCount = snapshot?.activeSessions.length ?? 0;
  const joinPath = snapshot?.joinPath ?? '/play';

  const remainingMs = featuredSession
    ? computeRemainingMs(featuredSession.deadlineAtMs, nowMs, serverOffsetMs)
    : 0;

  const bombMode = deriveBombMode(featuredSession, remainingMs, strikeFlash !== null);
  const liveTimerParts = formatSpectatorTimerWithCentiseconds(remainingMs);
  const cubeTimerText = isPlaying
    ? formatSpectatorTimer(remainingMs)
    : featuredSession?.status === 'solved'
      ? 'SAFE'
      : featuredSession?.status === 'failed'
        ? '00:00'
        : snapshot?.topRecord
          ? formatSpectatorTimer(snapshot.topRecord.scoreMs)
          : '01:30';

  const topRecord =
    snapshot?.topRecord ?? entries.find((entry) => entry.outcome === 'solved') ?? null;
  const attractSlides = useMemo(() => buildAttractSlides(topRecord, stats), [topRecord, stats]);
  const activeAttractSlide = attractSlides[attractIndex % attractSlides.length]!;
  const tickerItems = useMemo(() => buildTickerItems(snapshot, entries), [snapshot, entries]);
  const activeFeedItem = tickerItems[feedIndex % tickerItems.length]!;
  const latestModuleEvent = snapshot?.recentModuleEvents[0] ?? null;
  const defusalRatePercent =
    stats && stats.totalRounds > 0 ? Math.round(stats.successRate * 100) : null;
  const visibleEntries = entries.slice(0, LEADERBOARD_LIMIT);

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
          <span className="spectator-title">{snapshot?.eventName ?? 'Code or Explode'}</span>
        </div>

        <div className="spectator-topbar-meta">
          <span
            className={`spectator-live-indicator ${
              errorMessage || isStale ? 'is-degraded' : 'is-live'
            }`}
          >
            <span className="spectator-live-dot" aria-hidden="true" />
            {statusLabel}
          </span>
          <span className="spectator-rule-v" aria-hidden="true" />
          <span className="spectator-top-stat">
            <strong>{activePlayerCount}</strong> <span>Playing Now</span>
          </span>
          {defusalRatePercent !== null ? (
            <>
              <span className="spectator-rule-v" aria-hidden="true" />
              <span className="spectator-top-stat">
                <strong>{defusalRatePercent}%</strong> <span>Defusal Rate</span>
              </span>
            </>
          ) : null}
        </div>
      </header>

      {errorMessage ? (
        <div className="spectator-alert-banner" role="alert">
          Disconnected — {errorMessage}
        </div>
      ) : isStale && snapshot ? (
        <div className="spectator-alert-banner" role="status">
          Display is {statusLabel} — showing last known standings
        </div>
      ) : null}

      <div className="spectator-workspace">
        <section className="spectator-stage" aria-label="Live booth stage">
          <div className="spectator-stage-head">
            <h1 className="spectator-headline">CAN YOU DEFUSE THE BOMB?</h1>
            <p className="spectator-subheadline">
              Beat the clock on your phone · ~90s challenge · Win JetBrains Swag
            </p>
          </div>

          <div className="spectator-stage-body">
            <div className="spectator-scoreboard">
              {isPlaying && featuredSession ? (
                <>
                  <div className="spectator-clock-block">
                    <span className="spectator-clock-kicker">
                      TIME REMAINING · {featuredSession.difficulty.toUpperCase()}
                    </span>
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
                          {formatPenaltySeconds(featuredSession.strikes * DEFAULT_STRIKE_PENALTY_MS)}{' '}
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
                      {formatPenaltySeconds(DEFAULT_STRIKE_PENALTY_MS)} PENALTY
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
                strikes={featuredSession?.strikes ?? 0}
                maxStrikes={featuredSession?.maxStrikes ?? 3}
                solvedModules={featuredSession?.solvedModules ?? 2}
                totalModules={featuredSession?.totalModules ?? 4}
                timerText={cubeTimerText}
                activeCount={activePlayerCount}
                shakeKey={strikeFlash?.key ?? 0}
                latestShot={latestModuleEvent?.publicShot}
              />
            </div>
          </div>
        </section>

        <aside className="spectator-sidebar" aria-label="Leaderboard and QR join code">
          <div className="spectator-board">
            <div className="spectator-board-head">
              <h2 className="spectator-board-title">TOP DEFUSALS</h2>
              <div className="spectator-tabs" role="group" aria-label="Difficulty filter">
                {DIFFICULTIES.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`spectator-tab ${
                      difficulty === level ? 'spectator-tab-active' : ''
                    }`}
                    onClick={() => setDifficulty(level)}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {loadingBoard ? (
              <p className="spectator-empty">Loading standings...</p>
            ) : visibleEntries.length === 0 ? (
              <p className="spectator-empty">
                No completed {difficulty} runs yet. Scan below to claim #1.
              </p>
            ) : (
              <ol className="spectator-rank-list">
                {visibleEntries.map((entry) => (
                  <li
                    key={entry.resultId}
                    className={`spectator-rank-row ${
                      entry.rank === 1 ? 'spectator-rank-first' : ''
                    } ${entry.outcome === 'failed' ? 'spectator-rank-failed' : ''}`}
                  >
                    <span className="spectator-rank-num">{formatRankNumber(entry.rank)}</span>
                    <div className="spectator-rank-identity">
                      <span className="spectator-rank-name">{entry.playerName}</span>
                      <span className="spectator-rank-meta">
                        {entry.outcome === 'solved'
                          ? entry.strikes === 0
                            ? 'Clean'
                            : `${entry.strikes} ${entry.strikes === 1 ? 'strike' : 'strikes'}`
                          : `Exploded · ${entry.solvedModules}/${entry.totalModules}`}
                      </span>
                    </div>
                    <span className="spectator-rank-time">
                      {formatScoreSeconds(entry.scoreMs)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="spectator-qr-zone">
            <JoinQrCode joinPath={joinPath} variant="sidebar" />
          </div>
        </aside>
      </div>

      <footer className="spectator-ticker" aria-label="Live booth activity">
        <div className="spectator-ticker-label">
          <span className="spectator-ticker-square" aria-hidden="true" />
          <span>LATEST</span>
        </div>

        <div className="spectator-feed-line">
          <span key={`${feedIndex % tickerItems.length}-${activeFeedItem}`} className="spectator-feed-text">
            {activeFeedItem}
          </span>
        </div>

        <div className="spectator-record-anchor">
          <span className="spectator-record-anchor-label">RECORD</span>
          <strong className="spectator-record-anchor-time">
            {topRecord ? formatScoreSeconds(topRecord.scoreMs) : '—'}
          </strong>
          {topRecord ? (
            <span className="spectator-record-anchor-holder">{topRecord.playerName}</span>
          ) : null}
        </div>
      </footer>
    </div>
  );
}

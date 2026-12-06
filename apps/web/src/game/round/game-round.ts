import { getPublicState, type Difficulty, type RoundSettings, type StateValue } from '@codeorxplode/game-engine';
import type { ModuleAttempt } from '../../modules/registry.js';
import type { OfflineResultExport, OfflineResultSyncStatus, OfflineRound } from '../../offline/index.js';
import { isDeviceFace } from '../../scene/device-faces.js';
import type { ScenePlacement } from '../../scene/index.js';
import type { GameSoundCue } from './game-sound.js';
import type { SessionView } from './session-api.js';

export const TEST_ROUND_DIFFICULTY: Difficulty = 'easy';

export const TEST_ROUND_SETTINGS: RoundSettings = {
  durationMs: 90_000,
  maxStrikes: 3,
  strikePenaltyMs: 15_000,
  mode: 'solo',
  difficulty: TEST_ROUND_DIFFICULTY,
};

export type GameRoundStatus = 'waiting' | 'playing' | 'solved' | 'failed';

export type GameRoundReason = 'completed' | 'expired' | 'max-strikes' | null;

export type RoundMode = 'online' | 'offline' | 'practice';

export type ConnectionState = 'online' | 'offline' | 'syncing';

export interface RoundModel {
  readonly sessionId: string;
  readonly difficulty: Difficulty;
  readonly placements: readonly ScenePlacement[];
  readonly publicStates: Readonly<Record<string, StateValue>>;
  readonly status: GameRoundStatus;
  readonly revision: number;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModuleIds: readonly string[];
  readonly durationMs: number;
  readonly deadline: number | null;
  readonly finishedRemainingMs: number | null;
  readonly reason: GameRoundReason;
  readonly scoreMs: number | null;
  readonly nickname?: string;
  readonly attempt?: number | null;
  readonly elapsedMs?: number | null;
  readonly endedAtMs?: number | null;
}

export interface GameRoundView {
  readonly status: GameRoundStatus;
  readonly remainingMs: number;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedCount: number;
  readonly totalCount: number;
  readonly solvedModuleIds: readonly string[];
  readonly reason: GameRoundReason;
  readonly scoreMs: number | null;
  readonly awaitingConfirmation: boolean;
}

export interface RoundController {
  readonly mode: RoundMode;
  readonly model: RoundModel;
  readonly connection: ConnectionState;
  readonly pendingModuleIds: readonly string[];
  readonly attempts: Readonly<Record<string, ModuleAttempt>>;
  readonly offlineResult: OfflineResultExport | null;
  readonly offlineSyncStatus?: OfflineResultSyncStatus;
  readonly offlineSyncError?: string | null;
  readonly retryOfflineSync?: () => void;
  readonly resultError: string | null;
  readonly sendAction: (moduleId: string, payload: unknown) => void;
}

function toScenePlacement(placement: { instanceId: string; moduleId: string; face: string; slot: number }): ScenePlacement[] {
  return isDeviceFace(placement.face)
    ? [{ instanceId: placement.instanceId, moduleId: placement.moduleId, face: placement.face, slot: placement.slot }]
    : [];
}

function toReason(reason: string | null): GameRoundReason {
  return reason === 'completed' || reason === 'expired' || reason === 'max-strikes' ? reason : null;
}

export function fromOfflineRound(record: OfflineRound): RoundModel {
  const { round } = record;
  const publicStates = Object.fromEntries(getPublicState(round.snapshot).modules.map(({ moduleId, publicState }) => [moduleId, publicState]));
  const base = {
    sessionId: record.sessionId,
    difficulty: record.difficulty,
    placements: record.placements.flatMap(toScenePlacement),
    publicStates,
    revision: round.snapshot.revision,
    strikes: round.strikes,
    solvedModuleIds: round.solvedModuleIds,
  };
  if (round.status === 'waiting') {
    return {
      ...base, status: 'waiting', maxStrikes: TEST_ROUND_SETTINGS.maxStrikes, durationMs: TEST_ROUND_SETTINGS.durationMs,
      deadline: null, finishedRemainingMs: null, reason: null, scoreMs: null,
    };
  }
  const finished = round.status !== 'playing';
  return {
    ...base,
    status: round.status,
    maxStrikes: round.settings.maxStrikes,
    durationMs: round.settings.durationMs,
    deadline: round.deadline,
    finishedRemainingMs: finished ? Math.max(0, round.deadline - round.endedAt) : null,
    reason: finished ? round.reason : null,
    scoreMs: finished ? round.scoreMs : null,
  };
}

export function fromSessionView(session: SessionView, receivedAt: number): RoundModel {
  const clockOffset = session.serverTimeMs - receivedAt;
  const finished = session.status !== 'waiting' && session.status !== 'playing';
  const deadline = session.deadlineAtMs === null ? null : session.deadlineAtMs - clockOffset;
  const finishedRemainingMs = finished && session.deadlineAtMs !== null && session.endedAtMs !== null
    ? Math.max(0, session.deadlineAtMs - session.endedAtMs)
    : finished ? 0 : null;
  return {
    sessionId: session.sessionId,
    difficulty: session.difficulty,
    placements: session.modules.flatMap(toScenePlacement),
    publicStates: Object.fromEntries(session.modules.map(({ moduleId, publicState }) => [moduleId, publicState])),
    status: session.status === 'abandoned' ? 'failed' : session.status,
    revision: session.revision,
    strikes: session.strikes,
    maxStrikes: session.maxStrikes,
    solvedModuleIds: session.solvedModuleIds,
    durationMs: session.startedAtMs !== null && session.deadlineAtMs !== null ? session.deadlineAtMs - session.startedAtMs : TEST_ROUND_SETTINGS.durationMs,
    deadline,
    finishedRemainingMs,
    reason: toReason(session.reason),
    scoreMs: session.scoreMs,
    nickname: session.nickname,
    attempt: session.attempt ?? null,
    elapsedMs: session.startedAtMs !== null && session.endedAtMs !== null ? session.endedAtMs - session.startedAtMs : null,
    endedAtMs: session.endedAtMs === null ? null : session.endedAtMs - clockOffset,
  };
}

export function getGameRoundView(model: RoundModel, now: number): GameRoundView {
  const totalCount = new Set(model.placements.map((placement) => placement.moduleId)).size;
  const base = {
    strikes: model.strikes,
    maxStrikes: model.maxStrikes,
    solvedCount: model.solvedModuleIds.length,
    solvedModuleIds: model.solvedModuleIds,
    totalCount,
  };
  if (model.status === 'playing' && model.deadline !== null && now >= model.deadline) {
    return { ...base, status: 'failed', remainingMs: 0, reason: 'expired', scoreMs: null, awaitingConfirmation: true };
  }
  if (model.status === 'playing') {
    return { ...base, status: 'playing', remainingMs: Math.max(0, (model.deadline ?? now) - now), reason: null, scoreMs: null, awaitingConfirmation: false };
  }
  if (model.status === 'waiting') {
    return { ...base, status: 'waiting', remainingMs: model.durationMs, reason: null, scoreMs: null, awaitingConfirmation: false };
  }
  return {
    ...base,
    status: model.status,
    remainingMs: model.finishedRemainingMs ?? 0,
    reason: model.reason,
    scoreMs: model.scoreMs,
    awaitingConfirmation: false,
  };
}

export function formatRemainingTime(remainingMs: number): string {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function detectRoundCue(previous: RoundModel, next: RoundModel): GameSoundCue | null {
  if (previous === next || previous.sessionId !== next.sessionId) {
    return null;
  }
  if (next.status === 'solved' || next.status === 'failed') {
    return null;
  }
  if (next.strikes > previous.strikes) {
    return 'strike';
  }
  if (next.solvedModuleIds.length > previous.solvedModuleIds.length) {
    return 'solved';
  }
  return next.revision > previous.revision ? 'hit' : null;
}

export function detectFinishCue(previous: GameRoundStatus, next: GameRoundStatus): GameSoundCue | null {
  if (previous !== 'playing') {
    return null;
  }
  if (next === 'solved') {
    return 'defused';
  }
  return next === 'failed' ? 'exploded' : null;
}

export const URGENT_TICK_MS = 10_000;

export function detectTickCue(remainingMs: number): GameSoundCue {
  if (remainingMs <= URGENT_TICK_MS) {
    return 'urgentTick';
  }
  return Math.round(remainingMs / 1000) % 2 === 0 ? 'tick' : 'tock';
}

export function toModuleOutcome(previous: RoundModel, next: RoundModel, accepted: boolean): ModuleAttempt['outcome'] {
  if (!accepted) {
    return 'rejected';
  }
  return next.strikes > previous.strikes ? 'miss' : 'hit';
}

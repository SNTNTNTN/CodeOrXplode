import {
  ENGINE_VERSION,
  generate,
  generateLayout,
  getPublicState,
  reduceRound,
  type createEngine,
  type Difficulty,
  type EngineModuleInstance,
  type RoundSettings,
  type RoundState,
  type StateValue,
} from '@codeorxplode/game-engine';
import type { ScenePlacement } from '../../scene/index.js';
import type { GameSoundCue } from './game-sound.js';

export const TEST_ROUND_DIFFICULTY: Difficulty = 'easy';

export const TEST_ROUND_SETTINGS: RoundSettings = {
  durationMs: 300_000,
  maxStrikes: 3,
  strikePenaltyMs: 10_000,
  mode: 'solo',
  difficulty: TEST_ROUND_DIFFICULTY,
};

const LAYOUT_DIFFICULTIES = [
  { difficulty: 'hard', moduleCount: 5 },
  { difficulty: 'medium', moduleCount: 4 },
  { difficulty: 'easy', moduleCount: 3 },
] as const;

const FALLBACK_FACE = 'front';

export type GameEngine = Pick<ReturnType<typeof createEngine>, 'generate' | 'reduceRound' | 'getPublicState'>;

export const DEFAULT_GAME_ENGINE: GameEngine = { generate, reduceRound, getPublicState };

export interface GameRound {
  readonly engine: GameEngine;
  readonly placements: readonly ScenePlacement[];
  readonly state: RoundState;
  readonly nextActionNumber: number;
}

export interface CreateGameRoundInput {
  readonly sessionId: string;
  readonly seed: string;
  readonly moduleIds: readonly string[];
  readonly engine?: GameEngine;
}

export type GameRoundStatus = RoundState['status'];

export interface GameRoundView {
  readonly status: GameRoundStatus;
  readonly remainingMs: number;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedCount: number;
  readonly totalCount: number;
  readonly solvedModuleIds: readonly string[];
  readonly reason: 'completed' | 'expired' | 'max-strikes' | null;
  readonly scoreMs: number | null;
}

export interface SubmittedAction {
  readonly moduleId: string;
  readonly payload: unknown;
  readonly now: number;
}

function generatePlayableModules(engine: GameEngine, seed: string, moduleIds: readonly string[]): EngineModuleInstance[] {
  return [...new Set(moduleIds)].sort().flatMap((moduleId) => {
    try {
      return [engine.generate(moduleId, seed)];
    } catch {
      return [];
    }
  });
}

export function placeModules(seed: string, moduleIds: readonly string[]): readonly ScenePlacement[] {
  const layoutSize = LAYOUT_DIFFICULTIES.find(({ moduleCount }) => moduleIds.length >= moduleCount);
  if (layoutSize) {
    return generateLayout(seed, { difficulty: layoutSize.difficulty, allowedModuleIds: moduleIds.slice(0, layoutSize.moduleCount) });
  }
  return moduleIds.map((moduleId, slot) => ({ instanceId: `${FALLBACK_FACE}:${slot}`, moduleId, face: FALLBACK_FACE, slot }));
}

export function createGameRound({ sessionId, seed, moduleIds, engine = DEFAULT_GAME_ENGINE }: CreateGameRoundInput): GameRound {
  const modules = generatePlayableModules(engine, seed, moduleIds);
  if (modules.length === 0) {
    throw new Error('No playable modules are registered');
  }
  const placements = placeModules(seed, modules.map((module) => module.moduleId));
  const placedModules = modules.filter((module) => placements.some((placement) => placement.moduleId === module.moduleId));
  return {
    engine,
    placements,
    state: { status: 'waiting', snapshot: { sessionId, revision: 0, engineVersion: ENGINE_VERSION, modules: placedModules }, strikes: 0, actionIds: [], solvedModuleIds: [] },
    nextActionNumber: 1,
  };
}

export function startGameRound(round: GameRound, now: number, settings: RoundSettings = TEST_ROUND_SETTINGS): GameRound {
  return { ...round, state: round.engine.reduceRound(round.state, { type: 'start', now, settings }) };
}

export function tickGameRound(round: GameRound, now: number): GameRound {
  const state = round.engine.reduceRound(round.state, { type: 'tick', now });
  return state === round.state ? round : { ...round, state };
}

export function submitModuleAction(round: GameRound, { moduleId, payload, now }: SubmittedAction): GameRound {
  if (round.state.status !== 'playing') {
    return round;
  }
  const { snapshot } = round.state;
  const action = {
    sessionId: snapshot.sessionId,
    moduleId,
    actionId: `${snapshot.sessionId}:${round.nextActionNumber}`,
    revision: snapshot.revision,
    payload,
  };
  const state = round.engine.reduceRound(round.state, { type: 'action', now, action });
  return state === round.state ? round : { ...round, state, nextActionNumber: round.nextActionNumber + 1 };
}

export function getPublicModuleStates(round: GameRound): Readonly<Record<string, StateValue>> {
  return Object.fromEntries(round.engine.getPublicState(round.state.snapshot).modules.map(({ moduleId, publicState }) => [moduleId, publicState]));
}

export function getGameRoundView(round: GameRound, now: number): GameRoundView {
  const { state } = round;
  const totalCount = state.snapshot.modules.length;
  const base = {
    status: state.status,
    strikes: state.strikes,
    solvedCount: state.solvedModuleIds.length,
    solvedModuleIds: state.solvedModuleIds,
    totalCount,
  };
  if (state.status === 'waiting') {
    return { ...base, remainingMs: TEST_ROUND_SETTINGS.durationMs, maxStrikes: TEST_ROUND_SETTINGS.maxStrikes, reason: null, scoreMs: null };
  }
  if (state.status === 'playing') {
    return { ...base, remainingMs: Math.max(0, state.deadline - now), maxStrikes: state.settings.maxStrikes, reason: null, scoreMs: null };
  }
  return {
    ...base,
    remainingMs: Math.max(0, state.deadline - state.endedAt),
    maxStrikes: state.settings.maxStrikes,
    reason: state.reason,
    scoreMs: state.scoreMs,
  };
}

export function formatRemainingTime(remainingMs: number): string {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function detectRoundCue(previous: GameRound, next: GameRound): GameSoundCue | null {
  if (previous.state === next.state) {
    return null;
  }
  if (next.state.status === 'solved' || next.state.status === 'failed') {
    return previous.state.status === 'playing' ? (next.state.status === 'solved' ? 'win' : 'loss') : null;
  }
  if (next.state.strikes > previous.state.strikes) {
    return 'strike';
  }
  if (next.state.solvedModuleIds.length > previous.state.solvedModuleIds.length) {
    return 'solved';
  }
  return next.state.snapshot.revision > previous.state.snapshot.revision ? 'hit' : null;
}

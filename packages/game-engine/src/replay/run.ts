import { createFunctionShooterRound } from '../../modules/function-shooter/round.js';
import type { PocketEvent } from '../../modules/product-pool/physics.js';
import { createProductPoolRound, type PoolRound } from '../../modules/product-pool/round.js';
import { ENGINE_VERSION, type EngineAction, type EngineSnapshot } from '../index.js';
import { createRoundReducer, type RoundState } from '../round.js';
import { ReplayError, type EngineReplay, type ReplayAction } from './format.js';

export type ReplayActionResult = {
  readonly actionId: string;
  readonly accepted: boolean;
  readonly strike: boolean;
  readonly solved: boolean;
  readonly steps?: number;
  readonly pocketed?: readonly PocketEvent[];
};

export type ReplayResult = {
  readonly engineVersion: string;
  readonly moduleId: EngineReplay['moduleId'];
  readonly status: RoundState['status'];
  readonly reason: 'completed' | 'expired' | 'max-strikes' | null;
  readonly strikes: number;
  readonly revision: number;
  readonly scoreMs: number | null;
  readonly endedAtMs: number | null;
  readonly snapshot: EngineSnapshot;
  readonly actions: readonly ReplayActionResult[];
};

const tickOnly = createRoundReducer(() => undefined, () => []);

function toEngineAction(replay: EngineReplay, { actionId, moduleId, revision, payload }: ReplayAction): EngineAction {
  return { sessionId: replay.sessionId, actionId, moduleId, revision, payload };
}

function startSafely<T>(start: () => T): T {
  try {
    return start();
  } catch (error) {
    if (error instanceof RangeError) throw new ReplayError('INVALID_SETTINGS', error.message);
    throw error;
  }
}

function endRound(round: RoundState, replay: EngineReplay): RoundState {
  return replay.endAtMs === null ? round : tickOnly(round, { type: 'tick', now: replay.startedAt + replay.endAtMs });
}

function runFunctionShooter(replay: EngineReplay) {
  const game = createFunctionShooterRound(replay.seed, replay.sessionId);
  let round = startSafely(() => game.start(replay.startedAt, replay.settings));
  const actions = replay.actions.map((action): ReplayActionResult => {
    const result = game.submitShot(round, toEngineAction(replay, action), replay.startedAt + action.atMs);
    round = result.round;
    return {
      actionId: action.actionId,
      accepted: result.outcome !== 'rejected',
      strike: result.outcome === 'miss',
      solved: result.outcome === 'hit',
    };
  });
  return { round: endRound(round, replay), actions };
}

function settleActiveShot(game: ReturnType<typeof createProductPoolRound>, state: PoolRound): PoolRound {
  const playback = state.activeShot?.playback;
  return playback ? game.settleShot(state, playback.startedAt + playback.durationMs) : state;
}

function runProductPool(replay: EngineReplay) {
  const game = createProductPoolRound(replay.seed, replay.sessionId);
  let state = startSafely(() => game.start(replay.startedAt, replay.settings));
  const actions = replay.actions.map((action): ReplayActionResult => {
    const now = replay.startedAt + action.atMs;
    const settled = game.settleShot(state, now);
    const next = game.submitShot(settled, toEngineAction(replay, action), now);
    state = next;
    const summary = next !== settled ? next.activeShot?.summary : undefined;
    return summary
      ? {
        actionId: action.actionId, accepted: true, strike: summary.strike, solved: summary.solved,
        steps: summary.steps, pocketed: summary.pocketed,
      }
      : { actionId: action.actionId, accepted: false, strike: false, solved: false };
  });
  return { round: endRound(settleActiveShot(game, state).round, replay), actions };
}

function summarize(replay: EngineReplay, round: RoundState, actions: readonly ReplayActionResult[]): ReplayResult {
  const finished = round.status === 'solved' || round.status === 'failed';
  const result: ReplayResult = {
    engineVersion: replay.engineVersion,
    moduleId: replay.moduleId,
    status: round.status,
    reason: finished ? round.reason : null,
    strikes: round.strikes,
    revision: round.snapshot.revision,
    scoreMs: finished ? round.scoreMs : null,
    endedAtMs: finished ? round.endedAt - replay.startedAt : null,
    snapshot: round.snapshot,
    actions,
  };
  return JSON.parse(JSON.stringify(result)) as ReplayResult;
}

export function runReplay(replay: EngineReplay): ReplayResult {
  if (replay.engineVersion !== ENGINE_VERSION) {
    throw new ReplayError('UNSUPPORTED_ENGINE_VERSION',
      `Replay needs engine ${replay.engineVersion}, this engine is ${ENGINE_VERSION}`);
  }
  const { round, actions } = replay.moduleId === 'function-shooter'
    ? runFunctionShooter(replay)
    : runProductPool(replay);
  return summarize(replay, round, actions);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]));
  }
  return value;
}

export function replayResultsEqual(actual: ReplayResult, expected: ReplayResult): boolean {
  return JSON.stringify(sortKeys(actual)) === JSON.stringify(sortKeys(expected));
}

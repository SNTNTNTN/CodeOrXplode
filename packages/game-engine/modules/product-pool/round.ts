import { createPrng, createRound, deriveModuleSeed, ENGINE_VERSION, type EngineAction, type EngineModuleInstance, type RoundSettings, type RoundState } from '../../src/index.js';
import { createRoundReducer } from '../../src/round.js';
import { generatePool, type PoolPublicState } from './generator.js';
import { MIN_SHOT_MS, STEPS_PER_SECOND, type PocketEvent } from './physics.js';
import { PRODUCT_POOL_ID, type Ball } from './table.js';
import { evaluatePoolShot, isPoolShot } from './validation.js';

type PoolModule = EngineModuleInstance & ReturnType<typeof generatePool>;
export type ShotPlayback = {
  readonly startedAt: number;
  readonly durationMs: number;
  readonly frames: readonly (readonly Ball[])[];
};
export type ShotSummary = {
  readonly solved: boolean;
  readonly strike: boolean;
  readonly durationMs: number;
  readonly steps: number;
  readonly pocketed: readonly PocketEvent[];
};
type ActiveShot = {
  readonly playback: ShotPlayback;
  readonly nextRound: RoundState;
  readonly summary: ShotSummary;
};
export type PoolRound = {
  readonly round: RoundState;
  readonly activeShot?: ActiveShot;
  readonly lastShot?: ShotSummary;
};

export function createProductPoolRound(seed: string, sessionId: string, version = ENGINE_VERSION) {
  const moduleSeed = deriveModuleSeed(seed, PRODUCT_POOL_ID, version);
  const generated = generatePool(createPrng(moduleSeed));
  const initialRound: PoolRound = {
    round: createRound({
      sessionId, revision: 0, engineVersion: version,
      modules: [{ ...generated, moduleId: PRODUCT_POOL_ID, seed: moduleSeed }],
    }),
  };

  function getPublicState(state: PoolRound): PoolPublicState {
    const { publicState } = state.round.snapshot.modules[0] as PoolModule;
    return publicState;
  }

  function start(now: number, settings: RoundSettings): PoolRound {
    const reduceRound = createRoundReducer(() => undefined, () => []);
    return { round: reduceRound(initialRound.round, { type: 'start', now, settings }) };
  }

  function submitShot(state: PoolRound, action: EngineAction, now: number): PoolRound {
    const { round, activeShot } = state;
    if (activeShot || round.status !== 'playing' || action.moduleId !== PRODUCT_POOL_ID
      || action.sessionId !== round.snapshot.sessionId || action.revision !== round.snapshot.revision
      || typeof action.actionId !== 'string' || !action.actionId.trim() || round.actionIds.includes(action.actionId)
      || !Number.isSafeInteger(now) || now < round.lastEventAt || !isPoolShot(action.payload)) return state;

    if (now >= round.deadline) {
      const reduceRound = createRoundReducer(() => undefined, () => []);
      return { ...state, round: reduceRound(round, { type: 'tick', now }) };
    }

    const module = round.snapshot.modules[0] as PoolModule;
    const frames: (readonly Ball[])[] = [];
    const result = evaluatePoolShot(getPublicState(state), module.solution, action.payload,
      (step, balls) => { frames[step] = balls; });
    const { simulation, strike, publicState } = result;
    const durationMs = Math.max(MIN_SHOT_MS, Math.ceil(1000 * simulation.steps / STEPS_PER_SECOND));
    const reduceRound = createRoundReducer((snapshot) => ({
      snapshot: {
        ...snapshot, revision: snapshot.revision + 1,
        modules: [{ ...module, publicState }],
      },
      hit: !strike, solved: publicState.solved,
    }), () => []);
    const nextRound = reduceRound(round, { type: 'action', action, now });
    return {
      ...state,
      activeShot: {
        playback: { startedAt: now, durationMs, frames },
        nextRound,
        summary: { solved: publicState.solved, strike, durationMs, steps: simulation.steps, pocketed: simulation.pocketed },
      },
    };
  }

  function settleShot(state: PoolRound, now: number): PoolRound {
    if (!state.activeShot || !Number.isSafeInteger(now)
      || now - state.activeShot.playback.startedAt < state.activeShot.playback.durationMs) return state;
    return { round: state.activeShot.nextRound, lastShot: state.activeShot.summary };
  }

  return { initialRound, getPublicState, start, submitShot, settleShot };
}

import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { functionShooter } from './index.js';
import { FUNCTION_SHOOTER_ID, isShot, readFunctionShooterState } from './rules.js';

export type ShotOutcome = 'hit' | 'miss' | 'rejected';

export function createFunctionShooterRound(seed: string, sessionId: string) {
  const engine = createEngine([functionShooter]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(FUNCTION_SHOOTER_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readFunctionShooterState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function submitShot(round: RoundState, action: EngineAction, now: number): {
    round: RoundState;
    outcome: ShotOutcome;
  } {
    const state = getPublicState(round);
    if (action.moduleId !== FUNCTION_SHOOTER_ID || !state
      || !isShot(action.payload) || action.payload.type !== state.type) {
      return { round, outcome: 'rejected' };
    }

    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) {
      return { round: next, outcome: 'rejected' };
    }
    return { round: next, outcome: next.strikes > round.strikes ? 'miss' : 'hit' };
  }

  return { initialRound, getPublicState, submitShot, start };
}

import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { holdButton } from './definition.js';
import { HOLD_BUTTON_ID, readHoldButtonState } from './rules.js';

export type HoldOutcome = 'solved' | 'strike' | 'rejected';

export function createHoldButtonRound(seed: string, sessionId: string) {
  const engine = createEngine([holdButton]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(HOLD_BUTTON_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readHoldButtonState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function release(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: HoldOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'solved' };
  }

  return { initialRound, getPublicState, start, release };
}

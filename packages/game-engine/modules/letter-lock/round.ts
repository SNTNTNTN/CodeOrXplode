import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { letterLock } from './definition.js';
import { LETTER_LOCK_ID, readLetterLockState } from './rules.js';

export type LockOutcome = 'solved' | 'strike' | 'rejected';

export function createLetterLockRound(seed: string, sessionId: string) {
  const engine = createEngine([letterLock]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(LETTER_LOCK_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readLetterLockState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function submit(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: LockOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'solved' };
  }

  return { initialRound, getPublicState, start, submit };
}

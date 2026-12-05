import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { ideKeypad } from './definition.js';
import { IDE_KEYPAD_ID, readIdeKeypadState } from './rules.js';

export type KeypadOutcome = 'correct' | 'strike' | 'rejected';

export function createIdeKeypadRound(seed: string, sessionId: string) {
  const engine = createEngine([ideKeypad]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(IDE_KEYPAD_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readIdeKeypadState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function press(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: KeypadOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'correct' };
  }

  return { initialRound, getPublicState, start, press };
}

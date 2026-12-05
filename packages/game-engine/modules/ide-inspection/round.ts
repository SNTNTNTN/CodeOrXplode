import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { ideInspection } from './definition.js';
import { IDE_INSPECTION_ID, readIdeInspectionState } from './rules.js';

export type ChoiceOutcome = 'solved' | 'strike' | 'rejected';

export function createIdeInspectionRound(seed: string, sessionId: string) {
  const engine = createEngine([ideInspection]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(IDE_INSPECTION_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readIdeInspectionState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function choose(round: RoundState, action: EngineAction, now: number): {
    round: RoundState;
    outcome: ChoiceOutcome;
  } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) {
      return { round: next, outcome: 'rejected' };
    }
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'solved' };
  }

  return { initialRound, getPublicState, start, choose };
}

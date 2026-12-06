import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { wiresModule } from './definition.js';
import { readWiresState, WIRES_ID } from './rules.js';

export type WiresOutcome = 'solved' | 'strike' | 'rejected';

export function createWiresRound(seed: string, sessionId: string) {
  const engine = createEngine([wiresModule]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(WIRES_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readWiresState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function cut(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: WiresOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'solved' };
  }

  return { initialRound, getPublicState, start, cut };
}

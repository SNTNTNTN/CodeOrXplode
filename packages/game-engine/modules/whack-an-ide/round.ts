import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { whackAnIde } from './definition.js';
import { readWhackState, WHACK_AN_IDE_ID } from './rules.js';

export type WhackOutcome = 'hit' | 'strike' | 'rejected';

export function createWhackAnIdeRound(seed: string, sessionId: string) {
  const engine = createEngine([whackAnIde]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(WHACK_AN_IDE_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readWhackState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function act(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: WhackOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'hit' };
  }

  return { initialRound, getPublicState, start, act };
}

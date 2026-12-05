import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { codeOutput } from './definition.js';
import { CODE_OUTPUT_ID, readCodeOutputState } from './rules.js';

export type CodeOutputOutcome = 'solved' | 'strike' | 'rejected';

export function createCodeOutputRound(seed: string, sessionId: string) {
  const engine = createEngine([codeOutput]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(CODE_OUTPUT_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readCodeOutputState(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function submit(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: CodeOutputOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'solved' };
  }

  return { initialRound, getPublicState, start, submit };
}

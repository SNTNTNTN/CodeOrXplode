import { createEngine, createRound, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { techQuestions } from './definition.js';
import { readTechQuestionsView, TECH_QUESTIONS_ID } from './rules.js';

export type QuestionOutcome = 'correct' | 'strike' | 'rejected';

export function createTechQuestionsRound(seed: string, sessionId: string) {
  const engine = createEngine([techQuestions]);
  const initialRound = createRound({
    sessionId,
    engineVersion: engine.engineVersion,
    revision: 0,
    modules: [engine.generate(TECH_QUESTIONS_ID, seed)],
  });

  function getPublicState(round: RoundState) {
    return readTechQuestionsView(engine.getPublicState(round.snapshot).modules[0]?.publicState);
  }

  function start(now: number, settings: RoundSettings): RoundState {
    return engine.reduceRound(initialRound, { type: 'start', now, settings });
  }

  function submit(round: RoundState, action: EngineAction, now: number): { round: RoundState; outcome: QuestionOutcome } {
    const next = engine.reduceRound(round, { type: 'action', action, now });
    if (next.snapshot.revision === round.snapshot.revision) return { round: next, outcome: 'rejected' };
    return { round: next, outcome: next.strikes > round.strikes ? 'strike' : 'correct' };
  }

  return { initialRound, getPublicState, start, submit };
}

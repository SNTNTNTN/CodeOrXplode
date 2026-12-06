import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { QUESTION_BANK } from './bank.js';
import {
  checkAnswer, generateFromRandom, isAnswerPayload, readTechQuestionsModule, readTechQuestionsView, TECH_QUESTIONS_CONFIG,
  TECH_QUESTIONS_ID, toClientView, validateAnswer,
} from './rules.js';

export const techQuestions: ResolvedModuleDefinition = {
  moduleId: TECH_QUESTIONS_ID,
  generate(random) {
    const module = generateFromRandom(random, QUESTION_BANK, TECH_QUESTIONS_CONFIG);
    return {
      publicState: toClientView(module) as unknown as StateValue,
      solution: module as unknown as StateValue,
    };
  },
  validateAttempt: isAnswerPayload,
  resolveAttempt(publicState, solution, payload) {
    const view = readTechQuestionsView(publicState);
    const stored = readTechQuestionsModule(solution);
    if (!view || !stored || stored.questions.length !== view.questionCount) {
      return undefined;
    }
    const module = { ...stored, currentIndex: view.currentIndex };
    if (validateAnswer(module, payload) !== 'ok' || !isAnswerPayload(payload)) {
      return undefined;
    }
    const result = checkAnswer(module, payload.questionId, payload.optionId);
    return { publicState: toClientView(result.module) as unknown as StateValue, hit: result.correct };
  },
  isSolved(publicState) {
    return readTechQuestionsView(publicState)?.solved === true;
  },
};

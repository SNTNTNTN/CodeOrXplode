import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { CODE_OUTPUT_ID, generatePuzzle, isManualWord, isWord, readCodeOutputState } from './rules.js';

export const codeOutput: ResolvedModuleDefinition = {
  moduleId: CODE_OUTPUT_ID,
  generate(random) {
    const { publicState, solution } = generatePuzzle(random);
    return { publicState: publicState as unknown as StateValue, solution };
  },
  validateAttempt: isWord,
  resolveAttempt(publicState, solution, payload) {
    const state = readCodeOutputState(publicState);
    if (!state || state.solved || typeof solution !== 'string' || !isWord(payload) || !isManualWord(payload)) {
      return undefined;
    }
    const hit = payload === solution;
    return { publicState: (hit ? { ...state, solved: true } : state) as unknown as StateValue, hit };
  },
  isSolved(publicState) {
    return readCodeOutputState(publicState)?.solved === true;
  },
};

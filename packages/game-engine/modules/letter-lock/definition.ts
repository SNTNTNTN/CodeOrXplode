import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { fitsLock, generateLock, isWord, LETTER_LOCK_ID, readLetterLockState } from './rules.js';

export const letterLock: ResolvedModuleDefinition = {
  moduleId: LETTER_LOCK_ID,
  generate(random) {
    const { publicState, solution } = generateLock(random);
    return { publicState: publicState as unknown as StateValue, solution };
  },
  validateAttempt: isWord,
  resolveAttempt(publicState, solution, payload) {
    const state = readLetterLockState(publicState);
    if (!state || state.solved || typeof solution !== 'string' || !isWord(payload) || !fitsLock(state, payload)) {
      return undefined;
    }
    const hit = payload === solution;
    return { publicState: (hit ? { ...state, solved: true } : state) as unknown as StateValue, hit };
  },
  isSolved(publicState) {
    return readLetterLockState(publicState)?.solved === true;
  },
};

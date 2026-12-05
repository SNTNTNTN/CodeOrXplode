import type { ModuleDefinition } from '../../src/index.js';
import { generatePuzzle, IDE_INSPECTION_ID, isOptionId, readIdeInspectionState } from './rules.js';

export const ideInspection: ModuleDefinition = {
  moduleId: IDE_INSPECTION_ID,
  generate: generatePuzzle,
  validateAttempt: isOptionId,
  validate(publicState, solution, payload) {
    const state = readIdeInspectionState(publicState);
    return state !== undefined && !state.solved && isOptionId(payload) && payload === solution;
  },
  reduceAction(publicState) {
    const state = readIdeInspectionState(publicState);
    return state ? { ...state, solved: true } : publicState;
  },
  isSolved(publicState) {
    return readIdeInspectionState(publicState)?.solved === true;
  },
};

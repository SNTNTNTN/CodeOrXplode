import type { ModuleDefinition } from '../../src/index.js';
import { FUNCTION_SHOOTER_ID, generatePuzzle, isHit, isShot, readFunctionShooterState } from './rules.js';

export { getFunctionShooterManual } from './manual.js';

export const functionShooter: ModuleDefinition = {
  moduleId: FUNCTION_SHOOTER_ID,
  generate: generatePuzzle,
  validateAttempt: isShot,
  validate(publicState, _solution, payload) {
    const state = readFunctionShooterState(publicState);
    return state !== undefined && isShot(payload) && isHit(state, payload);
  },
  reduceAction(publicState) {
    const state = readFunctionShooterState(publicState);
    return state ? { ...state, solved: true } : publicState;
  },
  isSolved(publicState) {
    return readFunctionShooterState(publicState)?.solved === true;
  },
};

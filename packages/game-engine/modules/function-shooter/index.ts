import type { ResolvedModuleDefinition } from '../../src/index.js';
import { FUNCTION_SHOOTER_ID, generatePuzzle, isHit, isShot, readFunctionShooterState } from './rules.js';

export { getFunctionShooterManual } from './manual.js';

export const functionShooter: ResolvedModuleDefinition = {
  moduleId: FUNCTION_SHOOTER_ID,
  generate: generatePuzzle,
  validateAttempt: isShot,
  resolveAttempt(publicState, _solution, payload) {
    const state = readFunctionShooterState(publicState);
    if (!state || state.solved || !isShot(payload) || payload.type !== state.type) return undefined;
    return isHit(state, payload)
      ? { publicState: { ...state, solved: true }, hit: true }
      : { publicState, hit: false };
  },
  isSolved(publicState) {
    return readFunctionShooterState(publicState)?.solved === true;
  },
};

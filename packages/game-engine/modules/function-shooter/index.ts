import type { ResolvedModuleDefinition } from '../../src/index.js';
import { checkHit, FUNCTION_SHOOTER_ID, generatePuzzle, isShot, readFunctionShooterState, validateShot } from './rules.js';

export { getFunctionShooterManual } from './manual.js';
export {
  checkHit,
  evaluate,
  FUNCTION_SHOOTER_ID,
  FUNCTION_TYPES,
  FUNCTIONS,
  generate,
  getSliderValues,
  HIT_TOLERANCE,
  PREVIEW_MAX_X,
  readFunctionShooterState,
  validateShot,
  type FunctionConfig,
  type FunctionShooterState,
  type FunctionType,
  type GeneratedPuzzle,
  type Parameters,
  type Shot,
  type ShotError,
  type ShotValidation,
  type SliderConfig,
} from './rules.js';

export const functionShooter: ResolvedModuleDefinition = {
  moduleId: FUNCTION_SHOOTER_ID,
  generate: (random) => generatePuzzle(random),
  validateAttempt: isShot,
  resolveAttempt(publicState, _solution, payload) {
    const state = readFunctionShooterState(publicState);
    if (!state || !isShot(payload) || payload.type !== state.type || !validateShot(state, payload.params).ok) {
      return undefined;
    }
    return checkHit(state, payload.params)
      ? { publicState: { ...state, solved: true }, hit: true }
      : { publicState, hit: false };
  },
  isSolved(publicState) {
    return readFunctionShooterState(publicState)?.solved === true;
  },
};

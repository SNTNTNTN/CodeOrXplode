import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { fitsClock, generateHoldButton, HOLD_BUTTON_ID, isHoldRelease, isRightRelease, readHoldButtonState } from './rules.js';

export const holdButton: ResolvedModuleDefinition = {
  moduleId: HOLD_BUTTON_ID,
  generate(random) {
    const { publicState, solution } = generateHoldButton(random);
    return { publicState: publicState as unknown as StateValue, solution };
  },
  validateAttempt: isHoldRelease,
  resolveAttempt(publicState, solution, payload, context) {
    const state = readHoldButtonState(publicState);
    if (!state || state.solved || typeof solution !== 'number' || !isHoldRelease(payload) || !fitsClock(payload, context)) {
      return undefined;
    }
    const hit = isRightRelease(payload, solution);
    return { publicState: (hit ? { ...state, solved: true } : state) as unknown as StateValue, hit };
  },
  isSolved(publicState) {
    return readHoldButtonState(publicState)?.solved === true;
  },
};

import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { generateKeypad, IDE_BUTTONS, IDE_KEYPAD_ID, isIdeButton, readIdeKeypadState } from './rules.js';

export const ideKeypad: ResolvedModuleDefinition = {
  moduleId: IDE_KEYPAD_ID,
  generate(random) {
    const { publicState, solution } = generateKeypad(random);
    return { publicState: publicState as unknown as StateValue, solution: [...solution] };
  },
  validateAttempt: isIdeButton,
  resolveAttempt(publicState, solution, payload) {
    const state = readIdeKeypadState(publicState);
    if (!state || state.solved || !Array.isArray(solution) || !isIdeButton(payload) || state.pressed.includes(payload)) {
      return undefined;
    }
    if (solution[state.pressed.length] !== payload) {
      return { publicState: state as unknown as StateValue, hit: false };
    }
    const pressed = [...state.pressed, payload];
    const next = { ...state, pressed, solved: pressed.length === IDE_BUTTONS.length };
    return { publicState: next as unknown as StateValue, hit: true };
  },
  isSolved(publicState) {
    return readIdeKeypadState(publicState)?.solved === true;
  },
};

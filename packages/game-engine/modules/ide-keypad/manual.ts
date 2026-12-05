import type { Difficulty, ManualEntry } from '../../src/index.js';
import { IDE_BUTTONS, IDE_KEYPAD_ID, IDE_NAMES } from './rules.js';

const FORWARD_ORDER = IDE_BUTTONS.map((button) => IDE_NAMES[button]).join(' → ');
const REVERSE_ORDER = [...IDE_BUTTONS].reverse().map((button) => IDE_NAMES[button]).join(' → ');

export function getIdeKeypadManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: IDE_KEYPAD_ID,
    difficulty,
    title: 'IDE Keypad',
    rules: [
      'The keypad has four buttons, one for each JetBrains IDE logo. Press all four in the right order.',
      'Turn the device to its Bottom face and read the seven-character serial number. Its last character is always a digit.',
      `If the last digit is even (0, 2, 4, 6, 8), press ${FORWARD_ORDER}.`,
      `If the last digit is odd (1, 3, 5, 7, 9), press ${REVERSE_ORDER}.`,
      'A correct button lights up and stays lit. A wrong button costs one strike, and the lit buttons stay lit.',
    ],
    visibleInformation: [
      'Four IDE logo buttons in a 2×2 grid. Their positions change every round.',
      'The serial number is printed only on the Bottom face of the device.',
    ],
  };
}

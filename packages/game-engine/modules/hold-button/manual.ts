import type { Difficulty, ManualEntry } from '../../src/index.js';
import { HOLD_BUTTON_ID } from './rules.js';
import { WORDS } from './words.js';

export function getHoldButtonManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: HOLD_BUTTON_ID,
    difficulty,
    title: 'Hold Button',
    rules: [
      'The module has one big button with a word on it. Find the word in the table below.',
      'Press and hold the button. Keep holding until the last digit of the timer matches the digit for that word, then let go.',
      'Example: for AIR, release when the timer ends in 2, such as 3:52, 2:42 or 0:32.',
      'Releasing on any other digit costs one strike. You can hold the button again and retry.',
    ],
    visibleInformation: WORDS.map(({ label, digit }) => `${label}: release when the timer ends in ${digit}`),
  };
}

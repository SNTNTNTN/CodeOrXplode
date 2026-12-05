import type { Difficulty, ManualEntry } from '../../src/index.js';
import { QUESTIONS } from './questions.js';
import { LETTER_LOCK_ID } from './rules.js';

export function getLetterLockManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: LETTER_LOCK_ID,
    difficulty,
    title: 'Letter Lock',
    rules: [
      'The display shows a question number and up to five letter cards. Find that question below and answer it in capital letters.',
      'Turn each card with the arrows above and below it until the cards spell the answer, then press SUBMIT.',
      'Each card offers five letters and exactly one word answers the question. A wrong word costs one strike.',
    ],
    visibleInformation: QUESTIONS.map(({ code, prompt, answer }) => `Question ${code} (${answer.length} letters): ${prompt}`),
  };
}

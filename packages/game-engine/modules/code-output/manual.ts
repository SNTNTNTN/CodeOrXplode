import type { Difficulty, ManualEntry } from '../../src/index.js';
import { CODE_OUTPUT_ID } from './rules.js';
import { OUTPUT_WORDS } from './snippets.js';

export function getCodeOutputManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: CODE_OUTPUT_ID,
    difficulty,
    title: 'Code Output',
    rules: [
      'The screen shows a short C program. Work out exactly what it prints.',
      'Find that output in the table below and type the word next to it into the input field, then press SUBMIT.',
      'The output is only what printf writes: no spaces, no quotes and no new line. Letters are case-sensitive and numbers can be negative.',
      'A word from the table that does not match costs one strike. A word that is not in the table is not accepted and costs nothing.',
    ],
    visibleInformation: OUTPUT_WORDS.map(({ output, word }) => `Output ${output} → ${word}`),
  };
}

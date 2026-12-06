import type { Difficulty, ManualEntry } from '../../src/index.js';
import { TECH_QUESTIONS_CONFIG, TECH_QUESTIONS_ID } from './rules.js';

export function getTechQuestionsManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: TECH_QUESTIONS_ID,
    difficulty,
    title: 'Tech Questions',
    rules: [
      `The module asks ${TECH_QUESTIONS_CONFIG.questionsPerModule} questions in a row about keyboard shortcuts, regular expressions and tech trivia.`,
      'Tap the one correct answer out of four. A correct answer lights the next progress LED and shows the next question.',
      'A wrong answer costs one strike and the same question stays until it is answered correctly.',
      'Shortcuts refer to the default JetBrains IDE keymap. Players on macOS see the macOS variant of each shortcut.',
      'The module is solved when every progress LED and the status LED are green.',
    ],
    visibleInformation: [
      'The current question, an optional code snippet in monospace and four answer buttons in a 2×2 grid.',
      'One progress LED per question and a status LED that turns from red to green when the module is solved.',
    ],
  };
}

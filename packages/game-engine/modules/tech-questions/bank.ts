import rawQuestions from './questions.json' with { type: 'json' };
import { loadQuestionBank } from './rules.js';

export const QUESTION_BANK = loadQuestionBank(rawQuestions);

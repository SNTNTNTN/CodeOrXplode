import { createPrng } from '../../src/prng.js';

export const TECH_QUESTIONS_ID = 'tech-questions';
export const QUESTION_CATEGORIES = ['shortcut', 'regex', 'trivia'] as const;
export const QUESTION_DIFFICULTIES = [1, 2, 3] as const;
export const OPTIONS_PER_QUESTION = 4;
export const TECH_QUESTIONS_CONFIG: TechQuestionsConfig = { questionsPerModule: 3 };

export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];
export type QuestionDifficulty = (typeof QUESTION_DIFFICULTIES)[number];

export interface QuestionOption {
  readonly id: string;
  readonly text: string;
  readonly textMac?: string;
}

export interface BankQuestion {
  readonly id: string;
  readonly category: QuestionCategory;
  readonly difficulty: QuestionDifficulty;
  readonly text: string;
  readonly code?: string;
  readonly options: readonly QuestionOption[];
  readonly answerId: string;
  readonly explanation?: string;
}

export interface TechQuestionsConfig {
  readonly questionsPerModule: number;
}

export interface TechQuestion {
  readonly id: string;
  readonly category: QuestionCategory;
  readonly text: string;
  readonly code?: string;
  readonly options: readonly QuestionOption[];
  readonly explanation?: string;
}

export interface TechQuestionsModule {
  readonly questions: readonly TechQuestion[];
  readonly answers: Readonly<Record<string, string>>;
  readonly currentIndex: number;
}

export type ClientQuestion = Omit<TechQuestion, 'explanation'>;

export interface TechQuestionsView {
  readonly questionCount: number;
  readonly currentIndex: number;
  readonly solved: boolean;
  readonly question: ClientQuestion | null;
  readonly lastExplanation?: string;
}

export interface AnswerPayload {
  readonly questionId: string;
  readonly optionId: string;
}

export type AnswerError = 'invalid-payload' | 'already-solved' | 'stale-question' | 'unknown-option';

export interface AnswerResult {
  readonly correct: boolean;
  readonly solved: boolean;
  readonly module: TechQuestionsModule;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
  }
  return shuffled;
}

function copyOption({ id, text, textMac }: QuestionOption): QuestionOption {
  return textMac === undefined ? { id, text } : { id, text, textMac };
}

function toTechQuestion(question: BankQuestion, random: () => number): TechQuestion {
  const { id, category, text, code, explanation } = question;
  return {
    id,
    category,
    text,
    ...(code === undefined ? {} : { code }),
    options: shuffle(question.options, random).map(copyOption),
    ...(explanation === undefined ? {} : { explanation }),
  };
}

export function validateBank(bank: unknown): string[] {
  if (!Array.isArray(bank)) {
    return ['The question bank must be a JSON array of questions.'];
  }
  const errors: string[] = [];
  const seenIds = new Set<string>();
  bank.forEach((entry: unknown, index) => {
    const label = isRecord(entry) && isText(entry.id) ? `Question ${index + 1} (${entry.id})` : `Question ${index + 1}`;
    if (!isRecord(entry)) {
      errors.push(`${label}: must be an object.`);
      return;
    }
    const { id, category, difficulty, text, code, options, answerId, explanation } = entry;
    if (!isText(id)) {
      errors.push(`${label}: "id" must be a non-empty text.`);
    } else if (seenIds.has(id)) {
      errors.push(`${label}: duplicate id "${id}".`);
    } else {
      seenIds.add(id);
    }
    if (!QUESTION_CATEGORIES.includes(category as QuestionCategory)) {
      errors.push(`${label}: unknown category ${JSON.stringify(category)}, use one of ${QUESTION_CATEGORIES.join(', ')}.`);
    }
    if (!QUESTION_DIFFICULTIES.includes(difficulty as QuestionDifficulty)) {
      errors.push(`${label}: "difficulty" must be 1, 2 or 3.`);
    }
    if (!isText(text)) {
      errors.push(`${label}: "text" must be a non-empty text.`);
    }
    if (code !== undefined && !isText(code)) {
      errors.push(`${label}: "code" must be a non-empty text when present.`);
    }
    if (explanation !== undefined && !isText(explanation)) {
      errors.push(`${label}: "explanation" must be a non-empty text when present.`);
    }
    if (!Array.isArray(options) || options.length !== OPTIONS_PER_QUESTION) {
      errors.push(`${label}: must have exactly ${OPTIONS_PER_QUESTION} options.`);
      return;
    }
    const optionIds = new Set<string>();
    options.forEach((option: unknown, optionIndex) => {
      const optionLabel = `${label}, option ${optionIndex + 1}`;
      if (!isRecord(option)) {
        errors.push(`${optionLabel}: must be an object.`);
        return;
      }
      if (!isText(option.id)) {
        errors.push(`${optionLabel}: "id" must be a non-empty text.`);
      } else if (optionIds.has(option.id)) {
        errors.push(`${optionLabel}: duplicate option id "${option.id}".`);
      } else {
        optionIds.add(option.id);
      }
      if (!isText(option.text)) {
        errors.push(`${optionLabel}: "text" must be a non-empty text.`);
      }
      if (option.textMac !== undefined && !isText(option.textMac)) {
        errors.push(`${optionLabel}: "textMac" must be a non-empty text when present.`);
      }
    });
    if (typeof answerId !== 'string' || !optionIds.has(answerId)) {
      errors.push(`${label}: answerId ${JSON.stringify(answerId)} is not one of the option ids.`);
    }
  });
  return errors;
}

export function loadQuestionBank(bank: unknown): readonly BankQuestion[] {
  const errors = validateBank(bank);
  if (errors.length > 0) {
    throw new Error(`Invalid tech question bank:\n${errors.join('\n')}`);
  }
  return bank as readonly BankQuestion[];
}

export function generateFromRandom(
  random: () => number, bank: readonly BankQuestion[], config: TechQuestionsConfig = TECH_QUESTIONS_CONFIG,
): TechQuestionsModule {
  const { questionsPerModule } = config;
  if (!Number.isSafeInteger(questionsPerModule) || questionsPerModule < 1 || questionsPerModule > bank.length) {
    throw new RangeError(`Cannot draw ${questionsPerModule} questions from a bank of ${bank.length}`);
  }
  const picked = shuffle(bank, random).slice(0, questionsPerModule);
  return {
    questions: picked.map((question) => toTechQuestion(question, random)),
    answers: Object.fromEntries(picked.map(({ id, answerId }) => [id, answerId])),
    currentIndex: 0,
  };
}

export function generateTechQuestions(
  seed: string, bank: readonly BankQuestion[], config: TechQuestionsConfig = TECH_QUESTIONS_CONFIG,
): TechQuestionsModule {
  return generateFromRandom(createPrng(seed), bank, config);
}

export function isModuleSolved(module: TechQuestionsModule): boolean {
  return module.currentIndex >= module.questions.length;
}

export function toClientView(module: TechQuestionsModule): TechQuestionsView {
  const current = module.questions[module.currentIndex];
  const lastExplanation = module.questions[module.currentIndex - 1]?.explanation;
  return {
    questionCount: module.questions.length,
    currentIndex: module.currentIndex,
    solved: isModuleSolved(module),
    question: current
      ? {
        id: current.id,
        category: current.category,
        text: current.text,
        ...(current.code === undefined ? {} : { code: current.code }),
        options: current.options.map(copyOption),
      }
      : null,
    ...(lastExplanation === undefined ? {} : { lastExplanation }),
  };
}

export function isAnswerPayload(value: unknown): value is AnswerPayload {
  return isRecord(value) && isText(value.questionId) && isText(value.optionId);
}

export function validateAnswer(module: TechQuestionsModule, payload: unknown): 'ok' | AnswerError {
  if (!isAnswerPayload(payload)) return 'invalid-payload';
  if (isModuleSolved(module)) return 'already-solved';
  const current = module.questions[module.currentIndex];
  if (!current || current.id !== payload.questionId) return 'stale-question';
  return current.options.some(({ id }) => id === payload.optionId) ? 'ok' : 'unknown-option';
}

export function checkAnswer(module: TechQuestionsModule, questionId: string, optionId: string): AnswerResult {
  const error = validateAnswer(module, { questionId, optionId });
  if (error !== 'ok') {
    throw new RangeError(`Answer rejected: ${error}`);
  }
  const correct = module.answers[questionId] === optionId;
  const next = correct ? { ...module, currentIndex: module.currentIndex + 1 } : module;
  return { correct, solved: isModuleSolved(next), module: next };
}

function isOption(value: unknown): value is QuestionOption {
  return isRecord(value) && isText(value.id) && isText(value.text)
    && (value.textMac === undefined || isText(value.textMac));
}

function isClientQuestion(value: unknown): value is ClientQuestion {
  return isRecord(value) && isText(value.id) && isText(value.text)
    && QUESTION_CATEGORIES.includes(value.category as QuestionCategory)
    && (value.code === undefined || isText(value.code))
    && Array.isArray(value.options) && value.options.every(isOption);
}

export function readTechQuestionsView(value: unknown): TechQuestionsView | undefined {
  if (!isRecord(value)) return undefined;
  const { questionCount, currentIndex, solved, question, lastExplanation } = value;
  if (!Number.isSafeInteger(questionCount) || !Number.isSafeInteger(currentIndex)
    || typeof solved !== 'boolean' || (lastExplanation !== undefined && !isText(lastExplanation))) return undefined;
  const count = questionCount as number;
  const index = currentIndex as number;
  if (count < 1 || index < 0 || index > count || solved !== (index === count)) return undefined;
  if (solved ? question !== null : !isClientQuestion(question)) return undefined;
  return value as unknown as TechQuestionsView;
}

export function readTechQuestionsModule(value: unknown): TechQuestionsModule | undefined {
  if (!isRecord(value)) return undefined;
  const { questions, answers, currentIndex } = value;
  if (!Array.isArray(questions) || questions.length < 1 || !questions.every(isClientQuestion)
    || !isRecord(answers) || !questions.every(({ id }) => typeof answers[id] === 'string')
    || !Number.isSafeInteger(currentIndex) || (currentIndex as number) < 0
    || (currentIndex as number) > questions.length) return undefined;
  return value as unknown as TechQuestionsModule;
}

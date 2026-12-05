import { QUESTIONS, type LetterLockQuestion } from './questions.js';

export const LETTER_LOCK_ID = 'letter-lock';
export const MAX_SLOTS = 5;
export const LETTERS_PER_SLOT = 5;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const WORD_PATTERN = /^[A-Z]+$/;

export type LetterLockState = {
  readonly code: string;
  readonly slots: readonly (readonly string[])[];
  readonly start: readonly number[];
  readonly solved: boolean;
};

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
  }
  return shuffled;
}

export function createLock(question: LetterLockQuestion, random: () => number): {
  readonly publicState: LetterLockState;
  readonly solution: string;
} {
  const slots = [...question.answer].map((letter) => {
    const distractors = shuffle([...ALPHABET].filter((candidate) => candidate !== letter), random)
      .slice(0, LETTERS_PER_SLOT - 1);
    return shuffle([letter, ...distractors], random);
  });
  const start = slots.map(() => Math.floor(random() * LETTERS_PER_SLOT));
  if (slots.every((letters, index) => letters[start[index]!] === question.answer[index])) {
    start[0] = (start[0]! + 1) % LETTERS_PER_SLOT;
  }
  return { publicState: { code: question.code, slots, start, solved: false }, solution: question.answer };
}

export function generateLock(random: () => number) {
  return createLock(QUESTIONS[Math.floor(random() * QUESTIONS.length)]!, random);
}

export function isWord(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= MAX_SLOTS && WORD_PATTERN.test(value);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLetterList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.length > 0 && value.every((letter) => typeof letter === 'string');
}

export function readLetterLockState(value: unknown): LetterLockState | undefined {
  if (!isRecord(value)) return undefined;
  const { code, slots, start, solved } = value;
  if (typeof code !== 'string' || typeof solved !== 'boolean' || !Array.isArray(slots)
    || slots.length < 1 || slots.length > MAX_SLOTS || !slots.every(isLetterList)
    || !Array.isArray(start) || start.length !== slots.length) return undefined;
  const validStart = start.every((index, slot) =>
    typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < (slots[slot] as readonly string[]).length);
  return validStart ? value as unknown as LetterLockState : undefined;
}

export function fitsLock(state: LetterLockState, word: string): boolean {
  return word.length === state.slots.length && [...word].every((letter, index) => state.slots[index]!.includes(letter));
}

import { OUTPUT_WORDS, SNIPPETS, type CodeSnippet } from './snippets.js';

export const CODE_OUTPUT_ID = 'code-output';
export const MAX_WORD_LENGTH = 24;
const WORD_PATTERN = new RegExp(`^[A-Z]{1,${MAX_WORD_LENGTH}}$`);
const MANUAL_WORDS = new Set(OUTPUT_WORDS.map(({ word }) => word));

export type CodeOutputState = {
  readonly code: string;
  readonly lines: readonly string[];
  readonly solved: boolean;
};

export function getWordForOutput(output: string): string | undefined {
  return OUTPUT_WORDS.find((entry) => entry.output === output)?.word;
}

export function createPuzzle(snippet: CodeSnippet): { readonly publicState: CodeOutputState; readonly solution: string } {
  const word = getWordForOutput(snippet.output);
  if (!word) throw new RangeError(`No manual word for output ${snippet.output}`);
  return { publicState: { code: snippet.code, lines: snippet.lines, solved: false }, solution: word };
}

export function generatePuzzle(random: () => number) {
  return createPuzzle(SNIPPETS[Math.floor(random() * SNIPPETS.length)]!);
}

export function normalizeWord(value: string): string {
  return value.trim().toUpperCase();
}

export function isWord(value: unknown): value is string {
  return typeof value === 'string' && WORD_PATTERN.test(value);
}

export function isManualWord(word: string): boolean {
  return MANUAL_WORDS.has(word);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readCodeOutputState(value: unknown): CodeOutputState | undefined {
  if (!isRecord(value)) return undefined;
  const { code, lines, solved } = value;
  const valid = typeof code === 'string' && typeof solved === 'boolean' && Array.isArray(lines)
    && lines.length > 0 && lines.every((line) => typeof line === 'string');
  return valid ? { code, lines: lines as readonly string[], solved } : undefined;
}

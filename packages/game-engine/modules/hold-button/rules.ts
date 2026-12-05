import type { AttemptContext } from '../../src/index.js';
import { WORDS } from './words.js';

export const HOLD_BUTTON_ID = 'hold-button';
export const EARLY_TOLERANCE_SECONDS = 1;
export const LATE_TOLERANCE_SECONDS = 3;
const MAX_SHOWN_SECONDS = 24 * 60 * 60;

export type HoldButtonState = {
  readonly label: string;
  readonly solved: boolean;
};
export type HoldRelease = { readonly shownSeconds: number };

export function getShownSeconds(remainingMs: number): number {
  return Math.ceil(Math.max(0, remainingMs) / 1000);
}

export function generateHoldButton(random: () => number): { readonly publicState: HoldButtonState; readonly solution: number } {
  const word = WORDS[Math.floor(random() * WORDS.length)]!;
  return { publicState: { label: word.label, solved: false }, solution: word.digit };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isHoldRelease(value: unknown): value is HoldRelease {
  if (!isRecord(value) || Object.keys(value).length !== 1) return false;
  const { shownSeconds } = value;
  return typeof shownSeconds === 'number' && Number.isInteger(shownSeconds)
    && shownSeconds >= 0 && shownSeconds <= MAX_SHOWN_SECONDS;
}

export function readHoldButtonState(value: unknown): HoldButtonState | undefined {
  if (!isRecord(value)) return undefined;
  const { label, solved } = value;
  return typeof label === 'string' && label.length > 0 && typeof solved === 'boolean' ? { label, solved } : undefined;
}

export function fitsClock(release: HoldRelease, context: AttemptContext | undefined): boolean {
  if (!context) return true;
  const actual = getShownSeconds(context.remainingMs);
  return release.shownSeconds >= actual - EARLY_TOLERANCE_SECONDS && release.shownSeconds <= actual + LATE_TOLERANCE_SECONDS;
}

export function isRightRelease(release: HoldRelease, digit: number): boolean {
  return release.shownSeconds % 10 === digit;
}

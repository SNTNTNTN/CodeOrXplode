export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 16;
export const JOIN_CODE_LENGTH = 6;
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const NICKNAME_PATTERN = /^[\p{L}\p{N} _.-]+$/u;
const JOIN_CODE_PATTERN = new RegExp(`^[${JOIN_CODE_ALPHABET}]{${JOIN_CODE_LENGTH}}$`);

export type InputValidation = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: string };

export function normalizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function validateNickname(raw: string): InputValidation {
  const value = normalizeNickname(raw);
  const length = [...value].length;
  if (length === 0) {
    return { ok: false, error: 'Enter a nickname or team name.' };
  }
  if (length < NICKNAME_MIN_LENGTH) {
    return { ok: false, error: `Use at least ${NICKNAME_MIN_LENGTH} characters.` };
  }
  if (length > NICKNAME_MAX_LENGTH) {
    return { ok: false, error: `Use at most ${NICKNAME_MAX_LENGTH} characters.` };
  }
  if (!NICKNAME_PATTERN.test(value)) {
    return { ok: false, error: 'Use letters, numbers, spaces, dots, dashes or underscores.' };
  }
  return { ok: true, value };
}

export function normalizeJoinCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]+/g, '');
}

export function validateJoinCode(raw: string): InputValidation {
  const value = normalizeJoinCode(raw);
  if (value.length === 0) {
    return { ok: false, error: 'Enter the join code shown on the Defuser’s phone.' };
  }
  if (value.length !== JOIN_CODE_LENGTH) {
    return { ok: false, error: `The join code has ${JOIN_CODE_LENGTH} characters.` };
  }
  if (!JOIN_CODE_PATTERN.test(value)) {
    return { ok: false, error: 'The join code uses letters and digits 2–9 only.' };
  }
  return { ok: true, value };
}

import { describe, expect, it } from 'vitest';
import { normalizeJoinCode, normalizeNickname, validateJoinCode, validateNickname } from './player-input.js';

describe('nickname validation', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeNickname('  Null   Pointers  ')).toBe('Null Pointers');
    expect(validateNickname('  Null   Pointers  ')).toEqual({ ok: true, value: 'Null Pointers' });
  });

  it('accepts letters from any alphabet, digits and simple punctuation', () => {
    for (const nickname of ['Đorđe', 'Šćepan_99', 'dev.ops-2', 'AB']) {
      expect(validateNickname(nickname).ok).toBe(true);
    }
  });

  it.each([
    ['', 'Enter a nickname'],
    ['   ', 'Enter a nickname'],
    ['A', 'at least 2'],
    ['A'.repeat(17), 'at most 16'],
    ['<script>', 'Use letters'],
    ['bad😀name', 'Use letters'],
  ])('rejects %j', (nickname, message) => {
    const result = validateNickname(nickname);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain(message);
  });

  it('counts characters rather than UTF-16 units at the length limit', () => {
    expect(validateNickname('Đ'.repeat(16)).ok).toBe(true);
  });
});

describe('join code validation', () => {
  it('normalizes case, spaces and dashes', () => {
    expect(normalizeJoinCode(' ab3-x7k q ')).toBe('AB3X7KQ');
    expect(validateJoinCode('ab3 x7k')).toEqual({ ok: true, value: 'AB3X7K' });
  });

  it.each([
    ['', 'Enter the join code'],
    ['ABC', '6 characters'],
    ['ABCDEFG', '6 characters'],
    ['ABCDE0', 'digits 2–9'],
    ['ABCDEI', 'digits 2–9'],
    ['ABCDE!', 'digits 2–9'],
  ])('rejects %j', (code, message) => {
    const result = validateJoinCode(code);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain(message);
  });
});

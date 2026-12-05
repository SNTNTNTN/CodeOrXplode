import { describe, expect, it } from 'vitest';
import { createRoundSeed, resolveRoundSeed } from './round-seed.js';

describe('round seed', () => {
  it('uses a requested seed when present', () => {
    expect(resolveRoundSeed(' demo ', () => 'generated')).toBe('demo');
  });

  it('generates a seed when none is requested', () => {
    expect(resolveRoundSeed(null, () => 'generated')).toBe('generated');
    expect(resolveRoundSeed('   ', () => 'generated')).toBe('generated');
  });

  it('creates distinct non-empty seeds', () => {
    const first = createRoundSeed();
    expect(first.length).toBeGreaterThan(0);
    expect(createRoundSeed()).not.toBe(first);
  });
});

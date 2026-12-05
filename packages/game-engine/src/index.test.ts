import { describe, expect, it } from 'vitest';
import { generate } from './index.js';

describe('@codeorxplode/game-engine', () => {
  it('generate is a not-implemented stub', () => {
    expect(() => generate('test-module', 'seed')).toThrow('not implemented');
  });
});

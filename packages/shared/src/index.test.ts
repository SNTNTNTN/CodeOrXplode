import { describe, expect, it } from 'vitest';
import type { GameSnapshot } from './index.js';

describe('@codeorxplode/shared', () => {
  it('exposes the GameSnapshot type', () => {
    const snapshot: GameSnapshot = { sessionId: 's1', revision: 0, engineVersion: '0.0.0' };
    expect(snapshot.revision).toBe(0);
  });
});

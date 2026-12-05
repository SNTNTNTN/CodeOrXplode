import { describe, expect, it } from 'vitest';
import { ModuleContainer } from './index.js';

describe('@codeorxplode/ui', () => {
  it('exports ModuleContainer', () => {
    expect(typeof ModuleContainer).toBe('function');
  });
});

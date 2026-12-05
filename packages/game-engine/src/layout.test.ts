import { describe, expect, it } from 'vitest';
import { generateLayout, type Difficulty } from './index.js';

const allowedModuleIds = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot'];

describe('generateLayout', () => {
  it.each([
    ['easy', 3],
    ['medium', 4],
    ['hard', 5],
  ] satisfies [Difficulty, number][])('uses the configured module count for %s', (difficulty, count) => {
    const layout = generateLayout('booth', { difficulty, allowedModuleIds });

    expect(layout).toHaveLength(count);
    expect(new Set(layout.map(({ moduleId }) => moduleId)).size).toBe(count);
    expect(new Set(layout.map(({ instanceId }) => instanceId)).size).toBe(count);
    for (const { face, slot, moduleId, instanceId } of layout) {
      expect(['front', 'right', 'back', 'left']).toContain(face);
      expect([0, 1, 2]).toContain(slot);
      expect(allowedModuleIds).toContain(moduleId);
      expect(instanceId).toBe(`${face}:${slot}`);
    }
    for (const face of ['front', 'right', 'back', 'left']) {
      expect(layout.filter((placement) => placement.face === face).length).toBeLessThanOrEqual(3);
    }
  });

  it('preserves placements and IDs for the same seed and allowed set', () => {
    const config = { difficulty: 'hard', allowedModuleIds } as const;
    const expected = generateLayout('booth', config);

    expect(generateLayout('booth', config)).toEqual(expected);
    expect(generateLayout('booth', {
      ...config, allowedModuleIds: [...allowedModuleIds].reverse().concat('echo'),
    })).toEqual(expected);
  });

  it('uses the seed in both module selection and slot selection', () => {
    const config = { difficulty: 'easy', allowedModuleIds } as const;
    const first = generateLayout('first', config);
    const second = generateLayout('second', config);

    expect(first.map(({ moduleId }) => moduleId).sort()).not.toEqual(second.map(({ moduleId }) => moduleId).sort());
    expect(first.map(({ instanceId }) => instanceId).sort()).not.toEqual(second.map(({ instanceId }) => instanceId).sort());
  });

  it('rejects a configuration with too few distinct module types', () => {
    expect(() => generateLayout('booth', {
      difficulty: 'easy', allowedModuleIds: ['test-module', 'test-module', 'alpha'],
    })).toThrow('easy requires at least 3 distinct module types');
  });
});

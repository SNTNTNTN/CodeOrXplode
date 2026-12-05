import { afterEach, describe, expect, it, vi } from 'vitest';
import { getManualAnchorId, loadManualBook, type ManualSource } from './manual-book.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadManualBook', () => {
  it('loads public pages from the engine without any network request', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const book = loadManualBook('easy', ['test-module']);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(book.difficulty).toBe('easy');
    expect(book.missingModuleIds).toEqual([]);
    expect(book.entries).toHaveLength(1);
    expect(book.entries[0]).toMatchObject({ moduleId: 'test-module', title: 'Test Module' });
    expect(book.entries[0]!.rules.length).toBeGreaterThan(0);
  });

  it('keeps only title, rules and visible information', () => {
    const source: ManualSource = (difficulty, moduleIds) => moduleIds.map((moduleId) => ({
      moduleId,
      difficulty,
      title: 'Leaky',
      rules: ['Rule'],
      visibleInformation: ['Shown'],
      solution: 7,
      seed: 'secret-seed',
    }));

    const [entry] = loadManualBook('hard', ['leaky'], source).entries;

    expect(Object.keys(entry!).sort()).toEqual(['moduleId', 'rules', 'title', 'visibleInformation']);
    expect(JSON.stringify(entry)).not.toMatch(/solution|secret-seed/);
  });

  it('reports modules without a manual page instead of failing', () => {
    const book = loadManualBook('easy', ['zeta-unknown', 'test-module', 'test-module', 'alpha-unknown']);

    expect(book.entries.map((entry) => entry.moduleId)).toEqual(['test-module']);
    expect(book.missingModuleIds).toEqual(['alpha-unknown', 'zeta-unknown']);
  });

  it('treats an empty source result as a missing page', () => {
    expect(loadManualBook('easy', ['test-module'], () => []).missingModuleIds).toEqual(['test-module']);
  });
});

describe('getManualAnchorId', () => {
  it('builds a safe element id', () => {
    expect(getManualAnchorId('test-module')).toBe('manual-test-module');
    expect(getManualAnchorId('a b/c')).toBe('manual-a-b-c');
  });
});

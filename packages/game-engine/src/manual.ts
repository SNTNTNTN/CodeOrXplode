import type { Difficulty } from './layout.js';

export interface ManualEntry {
  readonly moduleId: string;
  readonly difficulty: Difficulty;
  readonly title: string;
  readonly rules: readonly string[];
  readonly visibleInformation: readonly string[];
}

const testModuleManual: Omit<ManualEntry, 'difficulty'> = {
  moduleId: 'test-module',
  title: 'Test Module',
  rules: [
    'Submit one digit from 0 to 9. A correct guess solves the module.',
    'An incorrect guess counts as a strike during a round.',
  ],
  visibleInformation: [
    'The module shows the available digits and whether it has been solved.',
  ],
};

const entries = new Map([[testModuleManual.moduleId, testModuleManual]]);

export function getManual(difficulty: Difficulty, moduleIds: readonly string[]): readonly ManualEntry[] {
  return [...new Set(moduleIds)].map((moduleId) => {
    const entry = entries.get(moduleId);
    if (!entry) {
      throw new RangeError(`No manual entry for module: ${moduleId}`);
    }
    return {
      moduleId,
      difficulty,
      title: entry.title,
      rules: [...entry.rules],
      visibleInformation: [...entry.visibleInformation],
    };
  });
}

import { getFunctionShooterManual } from '../modules/function-shooter/manual.js';
import { getIdeInspectionManual } from '../modules/ide-inspection/manual.js';
import { getCodeOutputManual } from '../modules/code-output/manual.js';
import { getHoldButtonManual } from '../modules/hold-button/manual.js';
import { getIdeKeypadManual } from '../modules/ide-keypad/manual.js';
import { getLetterLockManual } from '../modules/letter-lock/manual.js';
import { getWhackAnIdeManual } from '../modules/whack-an-ide/manual.js';
import { getWiresManual } from '../modules/wires/manual.js';
import { getProductPoolManual } from '../modules/product-pool/manual.js';
import { getTechQuestionsManual } from '../modules/tech-questions/manual.js';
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

type ManualSource = (difficulty: Difficulty) => Omit<ManualEntry, 'difficulty'>;

const MODULE_MANUALS: ReadonlyMap<string, ManualSource> = new Map<string, ManualSource>([
  [testModuleManual.moduleId, () => testModuleManual],
  ['code-output', getCodeOutputManual],
  ['function-shooter', getFunctionShooterManual],
  ['hold-button', getHoldButtonManual],
  ['ide-inspection', getIdeInspectionManual],
  ['ide-keypad', getIdeKeypadManual],
  ['letter-lock', getLetterLockManual],
  ['product-pool', getProductPoolManual],
  ['whack-an-ide', getWhackAnIdeManual],
  ['wires', getWiresManual],
  ['tech-questions', getTechQuestionsManual],
]);

export function getManual(difficulty: Difficulty, moduleIds: readonly string[]): readonly ManualEntry[] {
  return [...new Set(moduleIds)].map((moduleId) => {
    const entry = MODULE_MANUALS.get(moduleId)?.(difficulty);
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

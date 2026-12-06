import type { Difficulty, ManualEntry } from '../../src/index.js';
import { PRODUCTS } from './questions.js';
import { PRODUCT_POOL_ID } from './table.js';

export function getProductPoolManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: PRODUCT_POOL_ID,
    difficulty,
    title: 'Product Pool',
    rules: [
      'Read the engineering task and identify the matching JetBrains product.',
      'Start on the plain white cue ball. Pull opposite the intended direction, then release. Pull farther for more power.',
      'Release near the cue ball to cancel. The dotted line and ghost ball show the first contact. The arrow shows the struck ball’s starting direction.',
      'Pot the matching product to solve the module. Potting any other product costs one strike per shot. The cue ball returns to a clear spot if it is potted.',
    ],
    visibleInformation: [
      'Each product ball shows its product logo. TeamCity has no logo and shows TC instead.',
      ...Object.values(PRODUCTS),
    ],
  };
}

import type { Difficulty, ManualEntry } from '../../src/index.js';
import { HITS_TO_SOLVE, PRODUCT_NAMES, PRODUCTS, WHACK_AN_IDE_ID } from './rules.js';

export function getWhackAnIdeManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: WHACK_AN_IDE_ID,
    difficulty,
    title: 'Whack-an-IDE',
    rules: [
      'Turn the device to its Top face. The sticker there shows which JetBrains logo is your target.',
      'Open the module. Logos pop out of the nine holes one at a time and stay up for only half a second.',
      `Whack the target logo ${HITS_TO_SOLVE} times to solve the module.`,
      'Whacking any other logo costs one strike. Letting the target logo hide again without whacking it also costs one strike.',
      'The holes are quiet while the module is closed, so check the sticker first and then open the module.',
    ],
    visibleInformation: [
      `Possible logos: ${PRODUCTS.map((product) => PRODUCT_NAMES[product]).join(', ')}.`,
      'The target sticker is printed only on the Top face of the device.',
    ],
  };
}

import type { Difficulty, ManualEntry } from '../../src/index.js';
import { WIRE_RULES, WIRES_ID } from './rules.js';

export function getWiresManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: WIRES_ID,
    difficulty,
    title: 'Wires',
    rules: [
      'The module has four horizontal wires, one each of blue, red, white and black, stacked from top to bottom.',
      'Go through the rules below in order and follow only the first rule that applies. Exactly one wire is correct.',
      'Wires are counted from the top: top, second, third, bottom.',
      'Tap a wire to cut it. The right wire solves the module. A wrong wire costs one strike and stays cut.',
    ],
    visibleInformation: WIRE_RULES.map((rule, index) => `${index + 1}. ${rule.text}`),
  };
}

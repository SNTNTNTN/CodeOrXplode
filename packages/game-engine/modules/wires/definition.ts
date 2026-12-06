import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { generateWires, isWireColor, readWiresState, WIRES_ID } from './rules.js';

export const wiresModule: ResolvedModuleDefinition = {
  moduleId: WIRES_ID,
  generate(random) {
    const { publicState, solution } = generateWires(random);
    return { publicState: publicState as unknown as StateValue, solution };
  },
  validateAttempt: isWireColor,
  resolveAttempt(publicState, solution, payload) {
    const state = readWiresState(publicState);
    if (!state || state.solved || !isWireColor(solution) || !isWireColor(payload) || state.cut.includes(payload)) {
      return undefined;
    }
    const hit = payload === solution;
    const next = { ...state, cut: [...state.cut, payload], solved: hit };
    return { publicState: next as unknown as StateValue, hit };
  },
  isSolved(publicState) {
    return readWiresState(publicState)?.solved === true;
  },
};

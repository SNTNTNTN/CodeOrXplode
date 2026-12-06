import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { generateWhack, getPop, HITS_TO_SOLVE, isWhackPayload, readWhackState, WHACK_AN_IDE_ID } from './rules.js';

export const whackAnIde: ResolvedModuleDefinition = {
  moduleId: WHACK_AN_IDE_ID,
  generate(random) {
    const { publicState, solution } = generateWhack(random);
    return { publicState: publicState as unknown as StateValue, solution };
  },
  validateAttempt: isWhackPayload,
  resolveAttempt(publicState, solution, payload) {
    const state = readWhackState(publicState);
    if (!state || state.solved || solution !== state.target || !isWhackPayload(payload) || payload.pop < state.cursor) {
      return undefined;
    }
    const isTarget = getPop(state, payload.pop).product === state.target;
    if (payload.action === 'escape' && !isTarget) return undefined;
    const hit = payload.action === 'whack' && isTarget;
    const hits = state.hits + Number(hit);
    const next = { ...state, cursor: payload.pop + 1, hits, solved: hits >= HITS_TO_SOLVE };
    return { publicState: next as unknown as StateValue, hit };
  },
  isSolved(publicState) {
    return readWhackState(publicState)?.solved === true;
  },
};

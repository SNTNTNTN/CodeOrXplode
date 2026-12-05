import { createEngine, type ModuleDefinition, type StateValue } from '@codeorxplode/game-engine';

function isSolvedState(publicState: StateValue): boolean {
  return typeof publicState === 'object' && publicState !== null && 'solved' in publicState && publicState.solved === true;
}

export function createDigitModule(moduleId: string): ModuleDefinition {
  return {
    moduleId,
    generate: (random) => ({ publicState: { solved: false }, solution: Math.floor(random() * 10) }),
    validateAttempt: (payload) => typeof payload === 'number' && Number.isInteger(payload) && payload >= 0 && payload <= 9,
    isSolved: isSolvedState,
    validate: (publicState, solution, payload) => !isSolvedState(publicState) && payload === solution,
    reduceAction: () => ({ solved: true }),
  };
}

export const TWO_MODULE_IDS = ['alpha', 'beta'] as const;

export const twoModuleEngine = createEngine(TWO_MODULE_IDS.map(createDigitModule));

export function solutionFor(engine: Pick<typeof twoModuleEngine, 'generate'>, moduleId: string, seed: string): number {
  return engine.generate(moduleId, seed).solution as number;
}

export function wrongAnswerFor(solution: number): number {
  return (solution + 1) % 10;
}

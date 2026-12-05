import type { GameSnapshot, ModuleAction, ModuleInstance } from '@codeorxplode/shared';
import { createRoundReducer } from './round.js';

export { createRound } from './round.js';
export type { RoundEvent, RoundSettings, RoundState } from './round.js';

export const ENGINE_VERSION = '1.0.0';

export type StateValue =
  | null
  | boolean
  | number
  | string
  | readonly StateValue[]
  | { readonly [key: string]: StateValue };

export interface ModuleState {
  readonly publicState: StateValue;
  readonly solution: StateValue;
}

export type EngineModuleInstance = Readonly<ModuleInstance> & ModuleState;

export interface EngineSnapshot extends Readonly<GameSnapshot> {
  readonly modules: readonly EngineModuleInstance[];
}

export interface EngineAction extends Readonly<ModuleAction> {
  readonly payload?: unknown;
}

export interface PublicSnapshot extends Readonly<GameSnapshot> {
  readonly modules: readonly {
    readonly moduleId: string;
    readonly publicState: StateValue;
  }[];
}

export interface ModuleDefinition {
  readonly moduleId: string;
  generate(random: () => number): ModuleState;
  validate(publicState: StateValue, solution: StateValue, payload: unknown): boolean;
  reduceAction(publicState: StateValue, payload: unknown): StateValue;
  validateAttempt?(payload: unknown): boolean;
  isSolved?(publicState: StateValue): boolean;
}

export function deriveModuleSeed(seed: string, moduleId: string, engineVersion = ENGINE_VERSION): string {
  return JSON.stringify([engineVersion, seed, moduleId]);
}

export function createPrng(seed: string): () => number {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    state = Math.imul(state ^ seed.charCodeAt(index), 16777619);
  }

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  };
}

export function createEngine(definitions: readonly ModuleDefinition[], engineVersion = ENGINE_VERSION) {
  const registry = new Map<string, ModuleDefinition>();
  for (const definition of definitions) {
    if (registry.has(definition.moduleId)) {
      throw new Error(`Duplicate module: ${definition.moduleId}`);
    }
    registry.set(definition.moduleId, definition);
  }

  function requireSupportedVersion(snapshot: EngineSnapshot): void {
    if (snapshot.engineVersion !== engineVersion) {
      throw new Error(`Unsupported engine version: ${snapshot.engineVersion}`);
    }
  }

  function generate(moduleId: string, seed: string): EngineModuleInstance {
    const definition = registry.get(moduleId);
    if (!definition) {
      throw new Error(`Unknown module: ${moduleId}`);
    }

    const moduleSeed = deriveModuleSeed(seed, moduleId, engineVersion);
    const { publicState, solution } = definition.generate(createPrng(moduleSeed));
    return { moduleId, seed: moduleSeed, publicState, solution };
  }

  function findTarget(snapshot: EngineSnapshot, action: EngineAction) {
    requireSupportedVersion(snapshot);
    if (action.sessionId !== snapshot.sessionId || action.revision !== snapshot.revision) {
      return undefined;
    }

    const definition = registry.get(action.moduleId);
    const instance = snapshot.modules.find((module) => module.moduleId === action.moduleId);
    return definition && instance ? { definition, instance } : undefined;
  }

  function findValidTarget(snapshot: EngineSnapshot, action: EngineAction) {
    const target = findTarget(snapshot, action);
    return target?.definition.validate(target.instance.publicState, target.instance.solution, action.payload)
      ? target : undefined;
  }

  function validate(snapshot: EngineSnapshot, action: EngineAction): boolean {
    return findValidTarget(snapshot, action) !== undefined;
  }

  function reduceAction(snapshot: EngineSnapshot, action: EngineAction): EngineSnapshot {
    const target = findValidTarget(snapshot, action);
    if (!target) {
      return snapshot;
    }

    return updateModule(snapshot, target.instance, target.definition.reduceAction(target.instance.publicState, action.payload));
  }

  function updateModule(snapshot: EngineSnapshot, instance: EngineModuleInstance, publicState: StateValue): EngineSnapshot {
    return {
      ...snapshot,
      revision: snapshot.revision + 1,
      modules: snapshot.modules.map((module) =>
        module === instance ? { ...module, publicState } : module,
      ),
    };
  }

  function getPublicState(snapshot: EngineSnapshot): PublicSnapshot {
    requireSupportedVersion(snapshot);
    return {
      sessionId: snapshot.sessionId,
      revision: snapshot.revision,
      engineVersion: snapshot.engineVersion,
      modules: snapshot.modules.map(({ moduleId, publicState }) => ({ moduleId, publicState })),
    };
  }

  const reduceRound = createRoundReducer((snapshot, action) => {
    const target = findTarget(snapshot, action);
    if (!target) {
      return undefined;
    }
    const { definition, instance } = target;
    if (definition.validateAttempt && !definition.validateAttempt(action.payload)) {
      return undefined;
    }
    if (!definition.validate(instance.publicState, instance.solution, action.payload)) {
      return definition.validateAttempt
        ? { snapshot: { ...snapshot, revision: snapshot.revision + 1 }, hit: false, solved: false }
        : undefined;
    }
    const publicState = definition.reduceAction(instance.publicState, action.payload);
    return {
      snapshot: updateModule(snapshot, instance, publicState),
      hit: true,
      solved: definition.isSolved?.(publicState) ?? false,
    };
  }, (snapshot) => {
    requireSupportedVersion(snapshot);
    return snapshot.modules
      .filter((module) => registry.get(module.moduleId)?.isSolved?.(module.publicState))
      .map((module) => module.moduleId);
  });

  return { engineVersion, generate, validate, reduceAction, getPublicState, reduceRound };
}

const testModule: ModuleDefinition = {
  moduleId: 'test-module',
  generate(random) {
    return { publicState: { solved: false }, solution: Math.floor(random() * 10) };
  },
  validateAttempt(payload) {
    return typeof payload === 'number' && Number.isInteger(payload) && payload >= 0 && payload <= 9;
  },
  isSolved(publicState) {
    return typeof publicState === 'object' && publicState !== null &&
      'solved' in publicState && publicState.solved === true;
  },
  validate(publicState, solution, payload) {
    return typeof publicState === 'object'
      && publicState !== null
      && 'solved' in publicState
      && publicState.solved === false
      && payload === solution;
  },
  reduceAction() {
    return { solved: true };
  },
};

export const { generate, reduceAction, validate, getPublicState, reduceRound } = createEngine([testModule]);

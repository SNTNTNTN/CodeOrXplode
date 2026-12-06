import type { GameSnapshot, ModuleAction, ModuleInstance } from '@codeorxplode/shared';
import { codeOutput } from '../modules/code-output/definition.js';
import { functionShooter } from '../modules/function-shooter/index.js';
import { ideInspection } from '../modules/ide-inspection/definition.js';
import { holdButton } from '../modules/hold-button/definition.js';
import { ideKeypad } from '../modules/ide-keypad/definition.js';
import { letterLock } from '../modules/letter-lock/definition.js';
import { whackAnIde } from '../modules/whack-an-ide/definition.js';
import { wiresModule } from '../modules/wires/definition.js';
import { productPool } from '../modules/product-pool/definition.js';
import { techQuestions } from '../modules/tech-questions/definition.js';
import { createPrng } from './prng.js';
import { createRoundReducer } from './round.js';

export { createPrng } from './prng.js';
export { createRound } from './round.js';
export type { RoundEvent, RoundSettings, RoundState } from './round.js';
export { generateLayout } from './layout.js';
export type { BombFace, Difficulty, LayoutConfig, ModulePlacement } from './layout.js';
export { getManual } from './manual.js';
export type { ManualEntry } from './manual.js';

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

export interface AttemptContext {
  readonly remainingMs: number;
}

export interface ModuleAttempt {
  readonly publicState: StateValue;
  readonly hit: boolean;
}

interface ModuleDefinitionBase {
  readonly moduleId: string;
  generate(random: () => number): ModuleState;
  validateAttempt?(payload: unknown): boolean;
  isSolved?(publicState: StateValue): boolean;
}

export interface ValidatedModuleDefinition extends ModuleDefinitionBase {
  validate(publicState: StateValue, solution: StateValue, payload: unknown): boolean;
  reduceAction(publicState: StateValue, payload: unknown): StateValue;
  readonly resolveAttempt?: never;
}

export interface ResolvedModuleDefinition extends ModuleDefinitionBase {
  resolveAttempt(publicState: StateValue, solution: StateValue, payload: unknown, context?: AttemptContext): ModuleAttempt | undefined;
}

export type ModuleDefinition = ValidatedModuleDefinition | ResolvedModuleDefinition;

export function deriveModuleSeed(seed: string, moduleId: string, engineVersion = ENGINE_VERSION): string {
  return JSON.stringify([engineVersion, seed, moduleId]);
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

  function resolveAttempt(
    definition: ModuleDefinition, instance: EngineModuleInstance, payload: unknown, context?: AttemptContext,
  ): ModuleAttempt | undefined {
    if (definition.validateAttempt && !definition.validateAttempt(payload)) {
      return undefined;
    }
    if (definition.resolveAttempt) {
      return definition.resolveAttempt(instance.publicState, instance.solution, payload, context);
    }
    if (definition.validate(instance.publicState, instance.solution, payload)) {
      return { publicState: definition.reduceAction(instance.publicState, payload), hit: true };
    }
    return definition.validateAttempt ? { publicState: instance.publicState, hit: false } : undefined;
  }

  function findHit(snapshot: EngineSnapshot, action: EngineAction) {
    const target = findTarget(snapshot, action);
    const attempt = target && resolveAttempt(target.definition, target.instance, action.payload);
    return target && attempt?.hit ? { instance: target.instance, attempt } : undefined;
  }

  function validate(snapshot: EngineSnapshot, action: EngineAction): boolean {
    return findHit(snapshot, action) !== undefined;
  }

  function reduceAction(snapshot: EngineSnapshot, action: EngineAction): EngineSnapshot {
    const target = findHit(snapshot, action);
    return target ? updateModule(snapshot, target.instance, target.attempt.publicState) : snapshot;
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

  const reduceRound = createRoundReducer((snapshot, action, context) => {
    const target = findTarget(snapshot, action);
    if (!target) {
      return undefined;
    }
    const { definition, instance } = target;
    const attempt = resolveAttempt(definition, instance, action.payload, context);
    if (!attempt) {
      return undefined;
    }
    return {
      snapshot: updateModule(snapshot, instance, attempt.publicState),
      hit: attempt.hit,
      solved: definition.isSolved?.(attempt.publicState) ?? false,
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

export const DEFAULT_MODULE_DEFINITIONS: readonly ModuleDefinition[] = [testModule, codeOutput, functionShooter, holdButton, ideInspection, ideKeypad, letterLock, productPool, techQuestions, whackAnIde, wiresModule];

export const { generate, reduceAction, validate, getPublicState, reduceRound } = createEngine(DEFAULT_MODULE_DEFINITIONS);

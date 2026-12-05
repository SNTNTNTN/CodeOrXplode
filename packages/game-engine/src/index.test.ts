import { describe, expect, it } from 'vitest';
import {
  createEngine,
  ENGINE_VERSION,
  generate,
  getPublicState,
  reduceAction,
  validate,
  type EngineAction,
  type EngineSnapshot,
  type ModuleDefinition,
} from './index.js';

const seed = 'g01-seed';
const defaultModuleId = 'test-module';

const dial: ModuleDefinition = {
  moduleId: 'qa-dial',
  generate(random) {
    return { publicState: { position: 'start' }, solution: [random(), random()] };
  },
  validate(publicState, solution, payload) {
    return typeof publicState === 'object'
      && publicState !== null
      && 'position' in publicState
      && publicState.position === 'start'
      && payload === solution;
  },
  reduceAction() {
    return { position: 'end' };
  },
};

const switchModule: ModuleDefinition = {
  ...dial,
  moduleId: 'qa-switch',
};

function createScenario() {
  const engine = createEngine([dial, switchModule]);
  const target = engine.generate(dial.moduleId, seed);
  const other = engine.generate(switchModule.moduleId, seed);
  const snapshot: EngineSnapshot = {
    sessionId: 'qa-session',
    revision: 4,
    engineVersion: engine.engineVersion,
    modules: [target, other],
  };
  const action: EngineAction = {
    sessionId: snapshot.sessionId,
    revision: snapshot.revision,
    actionId: 'qa-action',
    moduleId: target.moduleId,
    payload: target.solution,
  };
  return { engine, target, other, snapshot, action };
}

describe('@codeorxplode/game-engine', () => {
  it('generates identical module state across engines with the same seed and version', () => {
    const first = createEngine([dial], ENGINE_VERSION);
    const second = createEngine([dial], ENGINE_VERSION);
    const instance = first.generate(dial.moduleId, seed);

    expect(instance.publicState).toEqual({ position: 'start' });
    expect(instance.solution).toHaveLength(2);
    expect(second.generate(dial.moduleId, seed)).toEqual(instance);
    expect(first.generate(dial.moduleId, 'other-seed').solution).not.toEqual(instance.solution);
  });

  it('dispatches generation, validation and reduction to a newly registered module', () => {
    const { engine, target, other, snapshot, action } = createScenario();

    expect(target.moduleId).toBe(dial.moduleId);
    expect(engine.validate(snapshot, action)).toBe(true);
    expect(engine.reduceAction(snapshot, action)).toEqual({
      ...snapshot,
      revision: snapshot.revision + 1,
      modules: [{ ...target, publicState: { position: 'end' } }, other],
    });
    expect(target.publicState).toEqual({ position: 'start' });
    expect(snapshot.revision).toBe(action.revision);
  });

  it('rejects generation for an unknown module and rejects duplicate registrations', () => {
    expect(() => createEngine([dial]).generate(switchModule.moduleId, seed))
      .toThrow(`Unknown module: ${switchModule.moduleId}`);
    expect(() => createEngine([dial, { ...dial }])).toThrow(`Duplicate module: ${dial.moduleId}`);
  });

  it.each([
    ['wrong session', { sessionId: 'other-session' }],
    ['stale revision', { revision: 3 }],
    ['unknown module', { moduleId: 'unregistered' }],
    ['wrong payload', { payload: null }],
  ] satisfies [string, Partial<EngineAction>][])('rejects an action with %s', (_, overrides) => {
    const { engine, snapshot, action } = createScenario();
    const invalidAction = { ...action, ...overrides };

    expect(engine.validate(snapshot, invalidAction)).toBe(false);
    expect(engine.reduceAction(snapshot, invalidAction)).toBe(snapshot);
  });

  it('rejects an action when its registered module is missing from the snapshot', () => {
    const { engine, snapshot, other, action } = createScenario();
    const withoutTarget = { ...snapshot, modules: [other] };

    expect(engine.validate(withoutTarget, action)).toBe(false);
    expect(engine.reduceAction(withoutTarget, action)).toBe(withoutTarget);
  });

  it('uses independent module seeds regardless of registration and generation order', () => {
    const { target, other } = createScenario();
    const reversed = createEngine([switchModule, dial]);

    expect(target.seed).not.toBe(other.seed);
    expect(target.solution).not.toEqual(other.solution);
    expect(reversed.generate(switchModule.moduleId, seed)).toEqual(other);
    expect(reversed.generate(dial.moduleId, seed)).toEqual(target);
    expect(createEngine([dial]).generate(dial.moduleId, seed)).toEqual(target);
  });

  it('uses the selected engine version for generation and snapshot compatibility', () => {
    const { engine, target, snapshot, action } = createScenario();
    const otherVersion = '2.0.0';
    const versioned = createEngine([dial], otherVersion);
    const versionedTarget = versioned.generate(dial.moduleId, seed);
    const versionedSnapshot = { ...snapshot, engineVersion: otherVersion, modules: [versionedTarget] };
    const versionedAction = { ...action, payload: versionedTarget.solution };

    expect(ENGINE_VERSION).toBe('1.0.0');
    expect(engine.engineVersion).toBe(ENGINE_VERSION);
    expect(versioned.engineVersion).toBe(otherVersion);
    expect(versionedTarget.seed).not.toBe(target.seed);
    expect(versionedTarget.solution).not.toEqual(target.solution);
    expect(versioned.validate(versionedSnapshot, versionedAction)).toBe(true);
    expect(versioned.getPublicState(versionedSnapshot).engineVersion).toBe(otherVersion);
    expect(() => engine.validate(versionedSnapshot, versionedAction)).toThrow('Unsupported engine version: 2.0.0');
    expect(() => engine.reduceAction(versionedSnapshot, versionedAction)).toThrow('Unsupported engine version: 2.0.0');
    expect(() => engine.getPublicState(versionedSnapshot)).toThrow('Unsupported engine version: 2.0.0');
  });

  it('exposes only public state through the default engine exports', () => {
    const target = generate(defaultModuleId, seed);
    const snapshot: EngineSnapshot = {
      sessionId: 'default-session',
      revision: 0,
      engineVersion: ENGINE_VERSION,
      modules: [target],
    };
    const action: EngineAction = {
      sessionId: snapshot.sessionId,
      revision: snapshot.revision,
      actionId: 'solve',
      moduleId: defaultModuleId,
      payload: target.solution,
    };

    expect(validate(snapshot, action)).toBe(true);
    expect(getPublicState(snapshot)).toStrictEqual({
      sessionId: snapshot.sessionId,
      revision: 0,
      engineVersion: ENGINE_VERSION,
      modules: [{ moduleId: defaultModuleId, publicState: { solved: false } }],
    });
    expect(getPublicState(reduceAction(snapshot, action))).toStrictEqual({
      sessionId: snapshot.sessionId,
      revision: 1,
      engineVersion: ENGINE_VERSION,
      modules: [{ moduleId: defaultModuleId, publicState: { solved: true } }],
    });
  });
});

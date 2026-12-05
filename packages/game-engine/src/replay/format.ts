import type { RoundSettings } from '../round.js';

export const REPLAY_FORMAT = 'codeorxplode.engine-replay';
export const REPLAY_FORMAT_VERSION = 1;
export const REPLAY_MODULE_IDS = ['function-shooter', 'product-pool'] as const;

export type ReplayModuleId = (typeof REPLAY_MODULE_IDS)[number];

export type ReplayAction = {
  readonly actionId: string;
  readonly moduleId: string;
  readonly revision: number;
  readonly atMs: number;
  readonly payload: unknown;
};

export type EngineReplay = {
  readonly format: typeof REPLAY_FORMAT;
  readonly formatVersion: typeof REPLAY_FORMAT_VERSION;
  readonly engineVersion: string;
  readonly sessionId: string;
  readonly seed: string;
  readonly moduleId: ReplayModuleId;
  readonly settings: RoundSettings;
  readonly startedAt: number;
  readonly endAtMs: number | null;
  readonly actions: readonly ReplayAction[];
};

export type ReplayErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_FORMAT'
  | 'UNSUPPORTED_FORMAT_VERSION'
  | 'UNSUPPORTED_ENGINE_VERSION'
  | 'UNKNOWN_MODULE'
  | 'INVALID_SETTINGS'
  | 'NON_FINITE_NUMBER';

export class ReplayError extends Error {
  constructor(readonly code: ReplayErrorCode, message: string) {
    super(message);
    this.name = 'ReplayError';
  }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function fail(message: string): never {
  throw new ReplayError('INVALID_FORMAT', message);
}

function readSettings(value: unknown): RoundSettings {
  if (!isRecord(value)) fail('settings must be an object');
  const { durationMs, maxStrikes, strikePenaltyMs, mode, difficulty } = value;
  if (typeof durationMs !== 'number' || typeof maxStrikes !== 'number' || typeof strikePenaltyMs !== 'number'
    || (mode !== 'solo' && mode !== 'duo') || typeof difficulty !== 'string') {
    fail('settings must contain durationMs, maxStrikes, strikePenaltyMs, mode and difficulty');
  }
  return { durationMs, maxStrikes, strikePenaltyMs, mode, difficulty };
}

function readAction(value: unknown, index: number): ReplayAction {
  if (!isRecord(value) || !Object.hasOwn(value, 'payload')) fail(`actions[${index}] must be an object with a payload`);
  const { actionId, moduleId, revision, atMs, payload } = value;
  if (typeof actionId !== 'string' || typeof moduleId !== 'string' || !isTime(revision) || !isTime(atMs)) {
    fail(`actions[${index}] needs a string actionId and moduleId and non-negative integer revision and atMs`);
  }
  return { actionId, moduleId, revision, atMs, payload };
}

export function findNonFiniteNumber(value: unknown, path = '$'): string | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? undefined : path;
  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      const found = findNonFiniteNumber(entry, `${path}[${index}]`);
      if (found) return found;
    }
    return undefined;
  }
  if (isRecord(value)) {
    for (const [key, entry] of Object.entries(value)) {
      const found = findNonFiniteNumber(entry, `${path}.${key}`);
      if (found) return found;
    }
  }
  return undefined;
}

export function readReplay(value: unknown): EngineReplay {
  if (!isRecord(value) || value.format !== REPLAY_FORMAT) fail(`format must be "${REPLAY_FORMAT}"`);
  if (value.formatVersion !== REPLAY_FORMAT_VERSION) {
    throw new ReplayError('UNSUPPORTED_FORMAT_VERSION', `formatVersion must be ${REPLAY_FORMAT_VERSION}`);
  }
  const { engineVersion, sessionId, seed, moduleId, settings, startedAt, endAtMs, actions } = value;
  if (!isText(engineVersion) || !isText(sessionId) || !isText(seed)) {
    fail('engineVersion, sessionId and seed must be non-empty strings');
  }
  if (!(REPLAY_MODULE_IDS as readonly unknown[]).includes(moduleId)) {
    throw new ReplayError('UNKNOWN_MODULE', `moduleId must be one of ${REPLAY_MODULE_IDS.join(', ')}`);
  }
  if (!isTime(startedAt)) fail('startedAt must be a non-negative integer in milliseconds');
  if (endAtMs !== null && !isTime(endAtMs)) fail('endAtMs must be null or a non-negative integer');
  if (!Array.isArray(actions)) fail('actions must be an array');
  return {
    format: REPLAY_FORMAT,
    formatVersion: REPLAY_FORMAT_VERSION,
    engineVersion,
    sessionId,
    seed,
    moduleId: moduleId as ReplayModuleId,
    settings: readSettings(settings),
    startedAt,
    endAtMs,
    actions: actions.map(readAction),
  };
}

export function serializeReplay(replay: EngineReplay): string {
  const nonFinite = findNonFiniteNumber(replay);
  if (nonFinite) {
    throw new ReplayError('NON_FINITE_NUMBER', `${nonFinite} is not a finite number and cannot be serialized`);
  }
  return JSON.stringify(readReplay(replay));
}

export function parseReplay(text: string): EngineReplay {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ReplayError('INVALID_JSON', 'Replay is not valid JSON');
  }
  return readReplay(value);
}

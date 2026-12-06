import {
  createRound,
  ENGINE_VERSION,
  generate,
  generateLayout,
  reduceRound,
  type Difficulty,
  type EngineSnapshot,
  type ModulePlacement,
  type RoundSettings,
  type RoundState,
} from '@codeorxplode/game-engine';

export const OFFLINE_MODULE_IDS: readonly string[] = ['test-module'];

export interface OfflineActionEntry {
  readonly actionId: string;
  readonly moduleId: string;
  readonly revision: number;
  readonly payload: unknown;
  readonly at: number;
}

export interface OfflineRound {
  readonly sessionId: string;
  readonly seed: string;
  readonly engineVersion: string;
  readonly difficulty: Difficulty;
  readonly placements: readonly ModulePlacement[];
  readonly round: RoundState;
  readonly actionLog: readonly OfflineActionEntry[];
}

export interface CreateOfflineRoundInput {
  readonly sessionId: string;
  readonly seed: string;
  readonly difficulty: Difficulty;
  readonly moduleIds?: readonly string[];
}

export interface OfflineMove {
  readonly actionId: string;
  readonly moduleId: string;
  readonly payload: unknown;
}

export interface OfflineMoveResult {
  readonly record: OfflineRound;
  readonly accepted: boolean;
}

export class OfflineEngineVersionError extends Error {
  constructor(readonly storedVersion: string) {
    super(`Offline round uses engine ${storedVersion}, this app runs ${ENGINE_VERSION}`);
    this.name = 'OfflineEngineVersionError';
  }
}

const MODULE_FACES = ['right', 'back', 'left'] as const;

function planModules(seed: string, difficulty: Difficulty, moduleIds: readonly string[]): readonly ModulePlacement[] {
  try {
    const generated = generateLayout(seed, { difficulty, allowedModuleIds: moduleIds });
    return generated.map((placement, index) => {
      const face = MODULE_FACES[index % MODULE_FACES.length]!;
      const slot = Math.floor(index / MODULE_FACES.length);
      return {
        instanceId: `${face}:${slot}`,
        moduleId: placement.moduleId,
        face,
        slot,
      };
    });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return moduleIds.map((moduleId, index) => {
      const face = MODULE_FACES[index % MODULE_FACES.length]!;
      const slot = Math.floor(index / MODULE_FACES.length);
      return { instanceId: `${face}:${slot}`, moduleId, face, slot };
    });
  }
}

export function createOfflineRound(input: CreateOfflineRoundInput): OfflineRound {
  const placements = planModules(input.seed, input.difficulty, input.moduleIds ?? OFFLINE_MODULE_IDS);
  const snapshot: EngineSnapshot = {
    sessionId: input.sessionId,
    revision: 0,
    engineVersion: ENGINE_VERSION,
    modules: [...new Set(placements.map((placement) => placement.moduleId))].map((moduleId) => generate(moduleId, input.seed)),
  };
  return {
    sessionId: input.sessionId,
    seed: input.seed,
    engineVersion: ENGINE_VERSION,
    difficulty: input.difficulty,
    placements,
    round: createRound(snapshot),
    actionLog: [],
  };
}

export function assertSupportedEngine(record: OfflineRound): void {
  if (record.engineVersion !== ENGINE_VERSION || record.round.snapshot.engineVersion !== ENGINE_VERSION) {
    throw new OfflineEngineVersionError(record.engineVersion);
  }
}

export function startOfflineRound(record: OfflineRound, settings: RoundSettings, now: number): OfflineRound {
  assertSupportedEngine(record);
  return { ...record, round: reduceRound(record.round, { type: 'start', now, settings }) };
}

export function syncOfflineClock(record: OfflineRound, now: number): OfflineRound {
  assertSupportedEngine(record);
  const round = reduceRound(record.round, { type: 'tick', now });
  return round === record.round ? record : { ...record, round };
}

export function applyOfflineMove(record: OfflineRound, move: OfflineMove, now: number): OfflineMoveResult {
  assertSupportedEngine(record);
  const revision = record.round.snapshot.revision;
  const round = reduceRound(record.round, {
    type: 'action',
    now,
    action: { sessionId: record.sessionId, actionId: move.actionId, moduleId: move.moduleId, revision, payload: move.payload },
  });
  if (!round.actionIds.includes(move.actionId) || record.round.actionIds.includes(move.actionId)) {
    return { record: round === record.round ? record : { ...record, round }, accepted: false };
  }
  const entry: OfflineActionEntry = { actionId: move.actionId, moduleId: move.moduleId, revision, payload: move.payload, at: now };
  return { record: { ...record, round, actionLog: [...record.actionLog, entry] }, accepted: true };
}

export function getRemainingMs(record: OfflineRound, now: number): number {
  const { round } = record;
  if (round.status === 'waiting') return 0;
  if (round.status !== 'playing') return Math.max(0, round.deadline - round.endedAt);
  return Math.max(0, round.deadline - now);
}

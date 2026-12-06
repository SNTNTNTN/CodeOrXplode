import type { Difficulty, RoundSettings } from '@codeorxplode/game-engine';
import { BoothError } from '../booth-error.js';
import { isUniqueConstraintError, withTransaction, type Db } from '../database/index.js';

export const EVENT_DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];
export const DEFAULT_REWARD_DURATION_MS = 8 * 60 * 60 * 1000;

const MAX_EVENT_NAME_LENGTH = 48;
const MAX_MODULE_TYPE_LENGTH = 64;
const MAX_ACTIVE_MODULE_TYPES = 20;
const FIXED_MODULE_COUNT = 3;

export interface EventSettings {
  readonly eventId: string;
  readonly eventName: string;
  readonly mode: 'solo';
  readonly durationMs: number;
  readonly difficulty: Difficulty;
  readonly activeModuleTypes: readonly string[];
  readonly moduleCount: number;
  readonly maxStrikes: number;
  readonly strikePenaltyMs: number;
  readonly acceptingSessions: boolean;
}

type StoredSettings = Omit<EventSettings, 'eventId' | 'eventName'>;

export interface EventSummary {
  readonly eventId: string;
  readonly eventName: string;
  readonly status: 'active' | 'closed';
  readonly createdAtMs: number;
  readonly closedAtMs?: number;
}

export interface RewardPolicy {
  readonly eventStartAtMs: number;
  readonly eventDurationMs: number;
  readonly totalWindows: number;
}

export interface ActiveEvent {
  readonly id: number;
  readonly status: 'active' | 'closed';
  readonly settings: EventSettings;
  readonly rewardPolicy: RewardPolicy;
}

export interface EventDefaults {
  readonly roundSettings: Omit<RoundSettings, 'difficulty'>;
  readonly difficulty: Difficulty;
  readonly activeModuleTypes: readonly string[];
  readonly moduleCount: number;
}

export interface EventServiceOptions {
  db: Db;
  defaults: EventDefaults;
  now?: () => number;
}

interface EventRow {
  id: number;
  name: string;
  active: number;
  is_current: number;
  settings: string | null;
  created_at: string;
  created_at_ms: number | null;
  closed_at_ms: number | null;
  reward_starts_at_ms: number | null;
  reward_duration_ms: number | null;
  reward_windows: number;
}

function integerInRange(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new BoothError('INVALID_INPUT', `${field} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function parseEventName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > MAX_EVENT_NAME_LENGTH) {
    throw new BoothError('INVALID_INPUT', `eventName must be a non-empty string of at most ${MAX_EVENT_NAME_LENGTH} characters`);
  }
  return value.trim();
}

function parseModuleTypes(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_ACTIVE_MODULE_TYPES ||
    !value.every((entry) => typeof entry === 'string' && entry.trim() && entry.length <= MAX_MODULE_TYPE_LENGTH)
  ) {
    throw new BoothError(
      'INVALID_INPUT',
      `activeModuleTypes must be a list of 1 to ${MAX_ACTIVE_MODULE_TYPES} module type names`,
    );
  }
  return [...new Set((value as string[]).map((entry) => entry.trim()))];
}

function applySettingsPatch(current: StoredSettings, patch: Record<string, unknown>): StoredSettings {
  const next = { ...current } as { -readonly [K in keyof StoredSettings]: StoredSettings[K] };
  if (patch.durationMs !== undefined) next.durationMs = integerInRange(patch.durationMs, 'durationMs', 30_000, 1_800_000);
  if (patch.difficulty !== undefined) {
    if (!(EVENT_DIFFICULTIES as readonly unknown[]).includes(patch.difficulty)) {
      throw new BoothError('INVALID_INPUT', `difficulty must be one of ${EVENT_DIFFICULTIES.join(', ')}`);
    }
    next.difficulty = patch.difficulty as Difficulty;
  }
  if (patch.activeModuleTypes !== undefined) next.activeModuleTypes = parseModuleTypes(patch.activeModuleTypes);
  next.moduleCount = FIXED_MODULE_COUNT;
  if (patch.maxStrikes !== undefined) next.maxStrikes = integerInRange(patch.maxStrikes, 'maxStrikes', 1, 10);
  if (patch.strikePenaltyMs !== undefined) {
    next.strikePenaltyMs = integerInRange(patch.strikePenaltyMs, 'strikePenaltyMs', 0, 120_000);
  }
  if (patch.acceptingSessions !== undefined) {
    if (typeof patch.acceptingSessions !== 'boolean') {
      throw new BoothError('INVALID_INPUT', 'acceptingSessions must be a boolean');
    }
    next.acceptingSessions = patch.acceptingSessions;
  }
  if (patch.mode !== undefined && patch.mode !== 'solo') {
    throw new BoothError('INVALID_INPUT', 'mode must be solo');
  }
  return next;
}

export function toRoundSettings(settings: EventSettings): Omit<RoundSettings, 'difficulty'> {
  return {
    durationMs: settings.durationMs,
    maxStrikes: settings.maxStrikes,
    strikePenaltyMs: settings.strikePenaltyMs,
    mode: settings.mode,
  };
}

export function createEventService({ db, defaults, now = Date.now }: EventServiceOptions) {
  const defaultSettings: StoredSettings = {
    mode: 'solo',
    durationMs: defaults.roundSettings.durationMs,
    difficulty: defaults.difficulty,
    activeModuleTypes: [...defaults.activeModuleTypes],
    moduleCount: defaults.moduleCount,
    maxStrikes: defaults.roundSettings.maxStrikes,
    strikePenaltyMs: defaults.roundSettings.strikePenaltyMs,
    acceptingSessions: true,
  };

  const selectCurrent = db.prepare('SELECT * FROM events WHERE is_current = 1 AND active = 1');
  const selectLatestActive = db.prepare('SELECT * FROM events WHERE active = 1 ORDER BY id DESC LIMIT 1');
  const selectById = db.prepare('SELECT * FROM events WHERE id = ?');
  const selectAll = db.prepare('SELECT * FROM events ORDER BY active DESC, id DESC');
  const selectNameTaken = db.prepare('SELECT 1 FROM events WHERE name = ?');
  const countEvents = db.prepare('SELECT COUNT(*) AS count FROM events');
  const clearCurrent = db.prepare('UPDATE events SET is_current = 0 WHERE is_current = 1');
  const markCurrent = db.prepare('UPDATE events SET is_current = 1 WHERE id = ?');
  const insertEvent = db.prepare(`
    INSERT INTO events (name, active, is_current, settings, created_at_ms, reward_starts_at_ms, reward_duration_ms, reward_windows)
    VALUES (@name, 1, 1, @settings, @createdAtMs, @createdAtMs, @rewardDurationMs, @rewardWindows)
  `);
  const closeEventById = db.prepare('UPDATE events SET active = 0, is_current = 0, closed_at_ms = ? WHERE id = ?');
  const updateEvent = db.prepare('UPDATE events SET name = @name, settings = @settings WHERE id = @id');
  const updatePolicy = db.prepare(`
    UPDATE events SET reward_starts_at_ms = @startsAtMs, reward_duration_ms = @durationMs, reward_windows = @windows
    WHERE id = @id
  `);

  function createdAtMs(row: EventRow): number {
    return row.created_at_ms ?? Date.parse(row.created_at);
  }

  function storedSettings(row: EventRow): StoredSettings {
    if (!row.settings) return { ...defaultSettings, moduleCount: FIXED_MODULE_COUNT };
    return { ...defaultSettings, ...(JSON.parse(row.settings) as Partial<StoredSettings>), moduleCount: FIXED_MODULE_COUNT };
  }

  function toActiveEvent(row: EventRow): ActiveEvent {
    const settings = storedSettings(row);
    return {
      id: row.id,
      status: row.active === 1 ? 'active' : 'closed',
      settings: {
        eventId: String(row.id),
        eventName: row.name,
        ...settings,
        acceptingSessions: row.active === 1 ? settings.acceptingSessions : false,
      },
      rewardPolicy: {
        eventStartAtMs: row.reward_starts_at_ms ?? createdAtMs(row),
        eventDurationMs: row.reward_duration_ms ?? DEFAULT_REWARD_DURATION_MS,
        totalWindows: row.reward_windows,
      },
    };
  }

  function toSummary(row: EventRow): EventSummary {
    return {
      eventId: String(row.id),
      eventName: row.name,
      status: row.active === 1 ? 'active' : 'closed',
      createdAtMs: createdAtMs(row),
      ...(row.closed_at_ms === null ? {} : { closedAtMs: row.closed_at_ms }),
    };
  }

  function nextDefaultName(): string {
    let index = (countEvents.get() as { count: number }).count + 1;
    while (selectNameTaken.get(`Event ${index}`)) index += 1;
    return `Event ${index}`;
  }

  function insert(name: string, settings: StoredSettings, rewardDurationMs: number, rewardWindows: number): EventRow {
    try {
      clearCurrent.run();
      const { lastInsertRowid } = insertEvent.run({
        name,
        settings: JSON.stringify(settings),
        createdAtMs: now(),
        rewardDurationMs,
        rewardWindows,
      });
      return selectById.get(lastInsertRowid) as EventRow;
    } catch (error) {
      if (isUniqueConstraintError(error)) throw new BoothError('CONFLICT', `An event named "${name}" already exists`);
      throw error;
    }
  }

  function promoteOrCreateActive(): EventRow {
    const existingActive = selectLatestActive.get() as EventRow | undefined;
    if (existingActive) {
      clearCurrent.run();
      markCurrent.run(existingActive.id);
      return selectById.get(existingActive.id) as EventRow;
    }
    return insert(nextDefaultName(), defaultSettings, DEFAULT_REWARD_DURATION_MS, 1);
  }

  function ensureActive(): ActiveEvent {
    return withTransaction(db, () => {
      const row = selectCurrent.get() as EventRow | undefined;
      return toActiveEvent(row ?? promoteOrCreateActive());
    });
  }

  function getActive(): ActiveEvent {
    const row = selectCurrent.get() as EventRow | undefined;
    return row ? toActiveEvent(row) : ensureActive();
  }

  function resolveStrictEventId(eventId: unknown): number {
    const id = typeof eventId === 'string' && /^\d+$/.test(eventId) ? Number(eventId) : NaN;
    if (!Number.isSafeInteger(id) || !selectById.get(id)) throw new BoothError('NOT_FOUND', 'Event not found');
    return id;
  }

  function resolveEventId(eventId: unknown): number {
    if (eventId === undefined || eventId === '') return getActive().id;
    return resolveStrictEventId(eventId);
  }

  function getById(id: number): ActiveEvent {
    const row = selectById.get(id) as EventRow | undefined;
    if (!row) throw new BoothError('NOT_FOUND', 'Event not found');
    return toActiveEvent(row);
  }

  function list(): EventSummary[] {
    getActive();
    return (selectAll.all() as EventRow[]).map(toSummary);
  }

  function create(eventName: unknown): EventSettings {
    return withTransaction(db, () => {
      const current = selectCurrent.get() as EventRow | undefined;
      const name = eventName === undefined ? nextDefaultName() : parseEventName(eventName);
      const settings = current
        ? { ...storedSettings(current), activeModuleTypes: [...defaultSettings.activeModuleTypes], acceptingSessions: true }
        : { ...defaultSettings, activeModuleTypes: [...defaultSettings.activeModuleTypes] };
      const created = insert(
        name,
        settings,
        current?.reward_duration_ms ?? DEFAULT_REWARD_DURATION_MS,
        current?.reward_windows ?? 1,
      );
      return toActiveEvent(created).settings;
    });
  }

  function select(eventId: unknown): EventSettings {
    return withTransaction(db, () => {
      const id = resolveEventId(eventId);
      const row = selectById.get(id) as EventRow;
      if (row.active === 1) {
        clearCurrent.run();
        markCurrent.run(row.id);
      }
      return toActiveEvent(selectById.get(row.id) as EventRow).settings;
    });
  }

  function close(eventId: unknown): EventSettings {
    return withTransaction(db, () => {
      const id = resolveEventId(eventId);
      const row = selectById.get(id) as EventRow;
      if (row.active !== 1) {
        throw new BoothError('CONFLICT', 'Event is already archived');
      }
      closeEventById.run(now(), row.id);
      const current = selectCurrent.get() as EventRow | undefined;
      return toActiveEvent(current ?? promoteOrCreateActive()).settings;
    });
  }

  function updateSettings(patch: Record<string, unknown>, eventId?: unknown): EventSettings {
    return withTransaction(db, () => {
      const targetId = resolveEventId(eventId);
      const row = selectById.get(targetId) as EventRow;
      if (row.active !== 1) {
        throw new BoothError('CONFLICT', 'Archived events cannot be edited');
      }
      const name = patch.eventName === undefined ? row.name : parseEventName(patch.eventName);
      const settings = applySettingsPatch(storedSettings(row), patch);
      try {
        updateEvent.run({ id: row.id, name, settings: JSON.stringify(settings) });
      } catch (error) {
        if (isUniqueConstraintError(error)) throw new BoothError('CONFLICT', `An event named "${name}" already exists`);
        throw error;
      }
      return getById(row.id).settings;
    });
  }

  function updateRewardPolicy(eventId: number, policy: Partial<RewardPolicy>): RewardPolicy {
    const current = getById(eventId).rewardPolicy;
    const next: RewardPolicy = {
      eventStartAtMs:
        policy.eventStartAtMs === undefined
          ? current.eventStartAtMs
          : integerInRange(policy.eventStartAtMs, 'eventStartAtMs', 0, Number.MAX_SAFE_INTEGER),
      eventDurationMs:
        policy.eventDurationMs === undefined
          ? current.eventDurationMs
          : integerInRange(policy.eventDurationMs, 'eventDurationMs', 60_000, 7 * 24 * 60 * 60 * 1000),
      totalWindows:
        policy.totalWindows === undefined ? current.totalWindows : integerInRange(policy.totalWindows, 'totalWindows', 1, 500),
    };
    updatePolicy.run({
      id: eventId,
      startsAtMs: next.eventStartAtMs,
      durationMs: next.eventDurationMs,
      windows: next.totalWindows,
    });
    return next;
  }

  function reset(eventName: unknown): EventSettings {
    return withTransaction(db, () => {
      const previous = selectCurrent.get() as EventRow | undefined;
      const name = eventName === undefined ? nextDefaultName() : parseEventName(eventName);
      if (previous) closeEventById.run(now(), previous.id);
      const settings = previous
        ? { ...storedSettings(previous), activeModuleTypes: [...defaultSettings.activeModuleTypes], acceptingSessions: true }
        : { ...defaultSettings, activeModuleTypes: [...defaultSettings.activeModuleTypes] };
      const created = insert(
        name,
        settings,
        previous?.reward_duration_ms ?? DEFAULT_REWARD_DURATION_MS,
        previous?.reward_windows ?? 1,
      );
      return toActiveEvent(created).settings;
    });
  }

  return { ensureActive, getActive, getById, resolveEventId, resolveStrictEventId, list, create, select, close, updateSettings, updateRewardPolicy, reset };
}

export type EventService = ReturnType<typeof createEventService>;

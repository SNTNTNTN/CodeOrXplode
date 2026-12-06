import { randomInt } from 'node:crypto';
import { BoothError } from '../booth-error.js';
import { isUniqueConstraintError, withTransaction, type Db } from '../database/index.js';
import type { EventService, RewardPolicy } from '../events/index.js';
import { tokenMatchesHash } from '../sessions/index.js';
import { currentWindowIndex, windowAvailability, windowDurationMs } from './quota.js';

const CLAIM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CLAIM_CODE_ATTEMPTS = 5;
const MAX_NAME_LENGTH = 48;
const MAX_TIER_LENGTH = 24;
const MAX_THRESHOLD_LENGTH = 160;
const MAX_STOCK = 100_000;

export type ClaimStatus = 'eligible' | 'claimed';

export interface RewardItem {
  readonly rewardId: string;
  readonly name: string;
  readonly tier: string;
  readonly initialStock: number;
  readonly remainingStock: number;
  readonly currentWindowQuota: number;
  readonly carryoverFromPrevious: number;
  readonly currentWindowRemaining: number;
  readonly availability: 'available' | 'unavailable';
  readonly thresholdDescription: string;
  readonly maxScoreMs: number | null;
  readonly enabled: boolean;
}

export interface RewardInventory {
  readonly eventId: string;
  readonly windows: RewardPolicy & { readonly windowDurationMs: number; readonly currentWindowIndex: number };
  readonly items: readonly RewardItem[];
}

export interface RewardClaim {
  readonly claimId: string;
  readonly claimCode: string;
  readonly eventId: string;
  readonly participantId: string;
  readonly playerName: string;
  readonly sessionId: string;
  readonly rewardId: string;
  readonly rewardName: string;
  readonly tier: string;
  readonly status: ClaimStatus;
  readonly windowIndex: number;
  readonly createdAtMs: number;
  readonly claimedAtMs?: number;
}

export interface RewardServiceOptions {
  db: Db;
  events: EventService;
  now?: () => number;
}

interface RewardRow {
  id: number;
  event_id: number;
  name: string;
  tier: string;
  stock: number;
  initial_stock: number;
  active: number;
  threshold_description: string;
  max_score_ms: number | null;
}

interface ClaimRow {
  id: number;
  code: string;
  event_id: number;
  participant_id: string;
  session_id: string;
  reward_id: number;
  window_index: number;
  created_at_ms: number;
  claimed_at_ms: number | null;
  player_name: string | null;
  reward_name: string;
  tier: string;
}

interface SessionRow {
  session_id: string;
  player_token_hash: string | null;
  participant_id: string | null;
  event_id: number | null;
  attempt: number | null;
}

interface ResultRow {
  outcome: string;
  score: number;
}

function text(value: unknown, field: string, maxLength: number, allowEmpty = false): string {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim()) || value.trim().length > maxLength) {
    throw new BoothError('INVALID_INPUT', `${field} must be a string of at most ${maxLength} characters`);
  }
  return value.trim();
}

function stockValue(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > MAX_STOCK) {
    throw new BoothError('INVALID_INPUT', `${field} must be an integer between 0 and ${MAX_STOCK}`);
  }
  return value;
}

function maxScoreValue(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new BoothError('INVALID_INPUT', 'maxScoreMs must be a positive integer or null');
  }
  return value;
}

function booleanValue(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new BoothError('INVALID_INPUT', `${field} must be a boolean`);
  return value;
}

function createClaimCode(): string {
  const pick = () => CLAIM_CODE_ALPHABET[randomInt(CLAIM_CODE_ALPHABET.length)];
  const part = () => Array.from({ length: 4 }, pick).join('');
  return `${part()}-${part()}`;
}

function strictestFirst(a: RewardRow, b: RewardRow): number {
  if (a.max_score_ms === null && b.max_score_ms !== null) return 1;
  if (a.max_score_ms !== null && b.max_score_ms === null) return -1;
  return (a.max_score_ms ?? 0) - (b.max_score_ms ?? 0) || a.id - b.id;
}

export function createRewardService({ db, events, now = Date.now }: RewardServiceOptions) {
  const selectRewards = db.prepare('SELECT * FROM rewards WHERE event_id = ? ORDER BY id');
  const selectReward = db.prepare('SELECT * FROM rewards WHERE id = ?');
  const insertReward = db.prepare(`
    INSERT INTO rewards (event_id, name, tier, stock, initial_stock, active, threshold_description, max_score_ms)
    VALUES (@eventId, @name, @tier, @initialStock, @initialStock, @active, @thresholdDescription, @maxScoreMs)
  `);
  const updateReward = db.prepare(`
    UPDATE rewards
    SET name = @name, tier = @tier, stock = @stock, initial_stock = @initialStock, active = @active,
        threshold_description = @thresholdDescription, max_score_ms = @maxScoreMs
    WHERE id = @id
  `);
  const takeStock = db.prepare('UPDATE rewards SET stock = stock - 1 WHERE id = ? AND stock > 0 AND active = 1');
  const countIssued = db.prepare(`
    SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN window_index < @windowIndex THEN 1 ELSE 0 END), 0) AS before
    FROM claims WHERE reward_id = @rewardId
  `);
  const claimColumns = `
    SELECT c.id, c.code, c.event_id, c.participant_id, c.session_id, c.reward_id, c.window_index, c.created_at_ms,
           c.claimed_at_ms, s.nickname AS player_name, r.name AS reward_name, r.tier
    FROM claims c
    JOIN rewards r ON r.id = c.reward_id
    LEFT JOIN sessions s ON s.session_id = c.session_id
  `;
  const selectClaimById = db.prepare(`${claimColumns} WHERE c.id = ?`);
  const selectClaimBySession = db.prepare(`${claimColumns} WHERE c.session_id = ?`);
  const selectClaimsByEvent = db.prepare(`${claimColumns} WHERE c.event_id = ? ORDER BY c.created_at_ms DESC, c.id DESC`);
  const selectParticipantClaim = db.prepare('SELECT 1 FROM claims WHERE event_id = ? AND participant_id = ?');
  const insertClaim = db.prepare(`
    INSERT INTO claims (reward_id, session_id, code, event_id, participant_id, window_index, created_at_ms)
    VALUES (@rewardId, @sessionId, @code, @eventId, @participantId, @windowIndex, @createdAtMs)
  `);
  const confirmClaim = db.prepare('UPDATE claims SET claimed_at_ms = ? WHERE id = ? AND claimed_at_ms IS NULL');
  const selectSession = db.prepare(
    'SELECT session_id, player_token_hash, participant_id, event_id, attempt FROM sessions WHERE session_id = ?',
  );
  const selectResult = db.prepare('SELECT outcome, score FROM results WHERE session_id = ?');

  function toItem(row: RewardRow, policy: RewardPolicy, windowIndex: number): RewardItem {
    const issued = countIssued.get({ rewardId: row.id, windowIndex }) as { total: number; before: number };
    const status = windowAvailability({
      initialStock: row.initial_stock,
      totalWindows: policy.totalWindows,
      windowIndex,
      issuedBeforeWindow: issued.before,
      issuedTotal: issued.total,
      enabled: row.active === 1,
    });
    return {
      rewardId: String(row.id),
      name: row.name,
      tier: row.tier,
      initialStock: row.initial_stock,
      remainingStock: row.stock,
      currentWindowQuota: status.currentWindowQuota,
      carryoverFromPrevious: status.carryoverFromPrevious,
      currentWindowRemaining: Math.min(status.currentWindowRemaining, row.stock),
      availability: status.available && row.stock > 0 ? 'available' : 'unavailable',
      thresholdDescription: row.threshold_description,
      maxScoreMs: row.max_score_ms,
      enabled: row.active === 1,
    };
  }

  function toClaim(row: ClaimRow): RewardClaim {
    return {
      claimId: String(row.id),
      claimCode: row.code,
      eventId: String(row.event_id),
      participantId: row.participant_id,
      playerName: row.player_name ?? '',
      sessionId: row.session_id,
      rewardId: String(row.reward_id),
      rewardName: row.reward_name,
      tier: row.tier,
      status: row.claimed_at_ms === null ? 'eligible' : 'claimed',
      windowIndex: row.window_index,
      createdAtMs: row.created_at_ms,
      ...(row.claimed_at_ms === null ? {} : { claimedAtMs: row.claimed_at_ms }),
    };
  }

  function inventory(eventId?: unknown): RewardInventory {
    const event = events.getById(events.resolveEventId(eventId));
    const policy = event.rewardPolicy;
    const windowIndex = currentWindowIndex(policy, now());
    return {
      eventId: event.settings.eventId,
      windows: { ...policy, windowDurationMs: windowDurationMs(policy), currentWindowIndex: windowIndex },
      items: (selectRewards.all(event.id) as RewardRow[]).map((row) => toItem(row, policy, windowIndex)),
    };
  }

  function createReward(input: Record<string, unknown>): RewardItem {
    return withTransaction(db, () => {
      const event = events.getById(events.resolveEventId(input.eventId));
      if (event.status !== 'active') {
        throw new BoothError('CONFLICT', 'Cannot add rewards to an archived event');
      }
      const { lastInsertRowid } = insertReward.run({
        eventId: event.id,
        name: text(input.name, 'name', MAX_NAME_LENGTH),
        tier: input.tier === undefined ? 'standard' : text(input.tier, 'tier', MAX_TIER_LENGTH),
        initialStock: stockValue(input.initialStock, 'initialStock'),
        active: input.enabled === undefined || booleanValue(input.enabled, 'enabled') ? 1 : 0,
        thresholdDescription:
          input.thresholdDescription === undefined
            ? ''
            : text(input.thresholdDescription, 'thresholdDescription', MAX_THRESHOLD_LENGTH, true),
        maxScoreMs: input.maxScoreMs === undefined ? null : maxScoreValue(input.maxScoreMs),
      });
      const policy = event.rewardPolicy;
      return toItem(selectReward.get(lastInsertRowid) as RewardRow, policy, currentWindowIndex(policy, now()));
    });
  }

  function updateItem(eventId: number, patch: unknown): void {
    if (typeof patch !== 'object' || patch === null) throw new BoothError('INVALID_INPUT', 'Each item must be an object');
    const item = patch as Record<string, unknown>;
    const id = typeof item.rewardId === 'string' && /^\d+$/.test(item.rewardId) ? Number(item.rewardId) : NaN;
    const row = Number.isSafeInteger(id) ? (selectReward.get(id) as RewardRow | undefined) : undefined;
    if (!row || row.event_id !== eventId) throw new BoothError('NOT_FOUND', `Reward ${String(item.rewardId)} not found`);
    const issued = row.initial_stock - row.stock;
    const initialStock = item.initialStock === undefined ? row.initial_stock : stockValue(item.initialStock, 'initialStock');
    if (initialStock < issued) {
      throw new BoothError('CONFLICT', `Initial stock for ${row.name} cannot be less than already issued (${issued})`);
    }
    updateReward.run({
      id: row.id,
      name: item.name === undefined ? row.name : text(item.name, 'name', MAX_NAME_LENGTH),
      tier: item.tier === undefined ? row.tier : text(item.tier, 'tier', MAX_TIER_LENGTH),
      initialStock,
      stock: initialStock - issued,
      active: item.enabled === undefined ? row.active : booleanValue(item.enabled, 'enabled') ? 1 : 0,
      thresholdDescription:
        item.thresholdDescription === undefined
          ? row.threshold_description
          : text(item.thresholdDescription, 'thresholdDescription', MAX_THRESHOLD_LENGTH, true),
      maxScoreMs: item.maxScoreMs === undefined ? row.max_score_ms : maxScoreValue(item.maxScoreMs),
    });
  }

  function updateConfig(input: Record<string, unknown>): RewardInventory {
    return withTransaction(db, () => {
      const event = events.getById(events.resolveEventId(input.eventId));
      if (event.status !== 'active') {
        throw new BoothError('CONFLICT', 'Cannot edit rewards on an archived event');
      }
      events.updateRewardPolicy(event.id, {
        eventStartAtMs: input.eventStartAtMs as number | undefined,
        eventDurationMs: input.eventDurationMs as number | undefined,
        totalWindows: input.totalWindows as number | undefined,
      });
      if (input.items !== undefined) {
        if (!Array.isArray(input.items)) throw new BoothError('INVALID_INPUT', 'items must be a list');
        for (const item of input.items) updateItem(event.id, item);
      }
      return inventory(event.settings.eventId);
    });
  }

  function authorizeSession(sessionId: unknown, token: unknown): SessionRow {
    const session = typeof sessionId === 'string' ? (selectSession.get(sessionId) as SessionRow | undefined) : undefined;
    if (!session) throw new BoothError('NOT_FOUND', 'Session not found');
    if (typeof token !== 'string' || !session.player_token_hash || !tokenMatchesHash(token, session.player_token_hash)) {
      throw new BoothError('UNAUTHORIZED', 'Invalid player token');
    }
    return session;
  }

  function pickReward(eventId: number, scoreMs: number, policy: RewardPolicy, windowIndex: number): RewardRow | undefined {
    return (selectRewards.all(eventId) as RewardRow[])
      .filter((row) => row.max_score_ms === null || scoreMs <= row.max_score_ms)
      .sort(strictestFirst)
      .find((row) => toItem(row, policy, windowIndex).availability === 'available');
  }

  function insertClaimWithCode(values: Record<string, unknown>): number {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return Number(insertClaim.run({ ...values, code: createClaimCode() }).lastInsertRowid);
      } catch (error) {
        const codeCollision = isUniqueConstraintError(error) && String(error).includes('claims.code');
        if (!codeCollision || attempt >= CLAIM_CODE_ATTEMPTS) throw error;
      }
    }
  }

  function claim(sessionId: unknown, token: unknown): { claim: RewardClaim; created: boolean } {
    const session = authorizeSession(sessionId, token);
    return withTransaction(db, () => {
      const existing = selectClaimBySession.get(session.session_id) as ClaimRow | undefined;
      if (existing) return { claim: toClaim(existing), created: false };

      const result = selectResult.get(session.session_id) as ResultRow | undefined;
      if (result?.outcome !== 'won') throw new BoothError('NOT_ELIGIBLE', 'Only a solved round can claim a reward');
      if (session.attempt !== 1) {
        throw new BoothError('NOT_ELIGIBLE', 'Only the first attempt of a participant can claim a reward');
      }
      if (!session.participant_id) {
        throw new BoothError('NOT_ELIGIBLE', 'The round was played without a participantId');
      }
      if (session.event_id === null) {
        throw new BoothError('NOT_ELIGIBLE', 'The round does not belong to an active event');
      }
      const event = events.getById(session.event_id);
      if (event.status !== 'active') {
        throw new BoothError('NOT_ELIGIBLE', 'The round does not belong to an active event');
      }
      if (selectParticipantClaim.get(event.id, session.participant_id)) {
        throw new BoothError('DUPLICATE_CLAIM', 'This participant already has a reward for this event');
      }

      const windowIndex = currentWindowIndex(event.rewardPolicy, now());
      const reward = pickReward(event.id, result.score, event.rewardPolicy, windowIndex);
      if (!reward || takeStock.run(reward.id).changes !== 1) {
        throw new BoothError('REWARD_UNAVAILABLE', 'No reward is available right now');
      }
      const claimId = insertClaimWithCode({
        rewardId: reward.id,
        sessionId: session.session_id,
        eventId: event.id,
        participantId: session.participant_id,
        windowIndex,
        createdAtMs: now(),
      });
      return { claim: toClaim(selectClaimById.get(claimId) as ClaimRow), created: true };
    });
  }

  function listClaims(eventId?: unknown): RewardClaim[] {
    return (selectClaimsByEvent.all(events.resolveEventId(eventId)) as ClaimRow[]).map(toClaim);
  }

  function confirm(claimId: unknown): RewardClaim {
    return withTransaction(db, () => {
      const id = typeof claimId === 'string' && /^\d+$/.test(claimId) ? Number(claimId) : NaN;
      const row = Number.isSafeInteger(id) ? (selectClaimById.get(id) as ClaimRow | undefined) : undefined;
      if (!row) throw new BoothError('NOT_FOUND', 'Claim not found');
      if (confirmClaim.run(now(), row.id).changes !== 1) {
        throw new BoothError('CONFLICT', 'Claim has already been handed over');
      }
      return toClaim(selectClaimById.get(row.id) as ClaimRow);
    });
  }

  return { inventory, createReward, updateConfig, claim, listClaims, confirm };
}

export type RewardService = ReturnType<typeof createRewardService>;

import type { AttemptContext, EngineAction, EngineSnapshot } from './index.js';

export interface RoundSettings {
  readonly durationMs: number;
  readonly maxStrikes: number;
  readonly strikePenaltyMs: number;
  readonly mode: 'solo' | 'duo';
  readonly difficulty: string;
}

interface RoundProgress {
  readonly snapshot: EngineSnapshot;
  readonly strikes: number;
  readonly actionIds: readonly string[];
  readonly solvedModuleIds: readonly string[];
}

interface ActiveRound extends RoundProgress {
  readonly settings: RoundSettings;
  readonly startedAt: number;
  readonly deadline: number;
  readonly lastEventAt: number;
}

type FinishedRound = ActiveRound & {
  readonly status: 'solved' | 'failed';
  readonly endedAt: number;
  readonly scoreMs: number;
  readonly reason: 'completed' | 'expired' | 'max-strikes';
};

export type RoundState =
  | (RoundProgress & { readonly status: 'waiting' })
  | (ActiveRound & { readonly status: 'playing' })
  | FinishedRound;

export type RoundEvent =
  | { readonly type: 'start'; readonly now: number; readonly settings: RoundSettings }
  | { readonly type: 'tick'; readonly now: number }
  | { readonly type: 'action'; readonly now: number; readonly action: EngineAction };

interface AttemptResult {
  readonly snapshot: EngineSnapshot;
  readonly hit: boolean;
  readonly solved: boolean;
}

export function createRound(snapshot: EngineSnapshot): RoundState {
  return { status: 'waiting', snapshot, strikes: 0, actionIds: [], solvedModuleIds: [] };
}

function startRound(
  round: RoundProgress, now: number, settings: RoundSettings, solvedModuleIds: readonly string[],
): RoundState {
  const { durationMs, maxStrikes, strikePenaltyMs, mode, difficulty } = settings;
  if (!Number.isSafeInteger(durationMs) || durationMs <= 0 ||
      !Number.isSafeInteger(maxStrikes) || maxStrikes <= 0 ||
      !Number.isSafeInteger(strikePenaltyMs) || strikePenaltyMs < 0 ||
      !Number.isSafeInteger(now + durationMs) ||
      !Number.isSafeInteger(durationMs + maxStrikes * strikePenaltyMs) ||
      (mode !== 'solo' && mode !== 'duo') || typeof difficulty !== 'string' || !difficulty.trim()) {
    throw new RangeError('Invalid round settings');
  }
  const active: ActiveRound & { readonly status: 'playing' } = {
    ...round, status: 'playing', startedAt: now, deadline: now + durationMs,
    lastEventAt: now, solvedModuleIds, settings: { durationMs, maxStrikes, strikePenaltyMs, mode, difficulty },
  };
  return solvedModuleIds.length === round.snapshot.modules.length
    ? finishRound(active, now, 'completed')
    : active;
}

function finishRound(round: ActiveRound, endedAt: number, reason: FinishedRound['reason']): FinishedRound {
  return {
    ...round, status: reason === 'completed' ? 'solved' : 'failed', reason, endedAt, lastEventAt: endedAt,
    scoreMs: endedAt - round.startedAt + round.strikes * round.settings.strikePenaltyMs,
  };
}

export function createRoundReducer(
  evaluate: (snapshot: EngineSnapshot, action: EngineAction, context: AttemptContext) => AttemptResult | undefined,
  getSolvedModuleIds: (snapshot: EngineSnapshot) => readonly string[],
) {
  return function reduceRound(round: RoundState, event: RoundEvent): RoundState {
    if (!Number.isSafeInteger(event.now) || event.now < 0) {
      return round;
    }
    if (round.status === 'waiting') {
      return event.type === 'start'
        ? startRound(round, event.now, event.settings, getSolvedModuleIds(round.snapshot))
        : round;
    }
    if (round.status !== 'playing' || event.type === 'start' || event.now < round.lastEventAt) {
      return round;
    }
    if (event.now >= round.deadline) {
      return finishRound(round, round.deadline, 'expired');
    }
    if (event.type === 'tick') {
      return event.now === round.lastEventAt ? round : { ...round, lastEventAt: event.now };
    }

    const { action } = event;
    if (typeof action.actionId !== 'string' || !action.actionId.trim() ||
        round.actionIds.includes(action.actionId) || round.solvedModuleIds.includes(action.moduleId)) {
      return round;
    }
    const result = evaluate(round.snapshot, action, { remainingMs: round.deadline - event.now });
    if (!result) {
      return round;
    }
    const next = {
      ...round, snapshot: result.snapshot, lastEventAt: event.now,
      deadline: result.hit ? round.deadline : round.deadline - round.settings.strikePenaltyMs,
      strikes: round.strikes + Number(!result.hit), actionIds: [...round.actionIds, action.actionId],
      solvedModuleIds: result.solved ? [...round.solvedModuleIds, action.moduleId] : round.solvedModuleIds,
    };
    if (next.strikes >= round.settings.maxStrikes) {
      return finishRound(next, event.now, 'max-strikes');
    }
    if (event.now >= next.deadline) {
      return finishRound(next, event.now, 'expired');
    }
    if (next.solvedModuleIds.length === next.snapshot.modules.length) {
      return finishRound(next, event.now, 'completed');
    }
    return next;
  };
}

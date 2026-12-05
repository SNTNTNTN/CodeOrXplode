import {
  findNonFiniteNumber,
  REPLAY_FORMAT,
  REPLAY_FORMAT_VERSION,
  runReplay,
  type EngineReplay,
} from '@codeorxplode/game-engine/replay';
import type { OfflineTicket } from './offline-ticket.js';
import type { OfflineStorage } from './storage.js';

export const OFFLINE_PAYLOAD_TAG = 'cxr';
export const OFFLINE_PAYLOAD_VERSION = 1;
export const MAX_QR_PAYLOAD_BYTES = 1_000;
export const MAX_OFFLINE_PAYLOAD_CHARS = 12_000;
export const OFFLINE_RESULTS_KEY = 'offlineResults';

export interface RecordedAction {
  readonly revision: number;
  readonly at: number;
  readonly payload: unknown;
}

export interface OfflineRecording {
  readonly startedAt: number;
  readonly endedAt: number | null;
  readonly actions: readonly RecordedAction[];
}

export interface OfflineClaim {
  readonly status: 'solved' | 'failed';
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly scoreMs: number | null;
}

export type OfflineResultTransport = 'qr' | 'manual';

export interface OfflineResultExport {
  readonly sessionId: string;
  readonly payload: string;
  readonly bytes: number;
  readonly transport: OfflineResultTransport;
  readonly claim: OfflineClaim;
  readonly createdAtMs: number;
}

export type OfflineResultErrorCode = 'ROUND_NOT_FINISHED' | 'NON_FINITE_NUMBER' | 'INVALID_RECORDING' | 'PAYLOAD_TOO_LARGE';

export class OfflineResultError extends Error {
  constructor(
    readonly code: OfflineResultErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'OfflineResultError';
  }
}

function toReplay(ticket: OfflineTicket, recording: OfflineRecording): EngineReplay {
  return {
    format: REPLAY_FORMAT,
    formatVersion: REPLAY_FORMAT_VERSION,
    engineVersion: ticket.engineVersion,
    sessionId: ticket.sessionId,
    seed: ticket.seed,
    moduleId: ticket.moduleId,
    settings: ticket.settings,
    startedAt: recording.startedAt,
    endAtMs: recording.endedAt === null ? null : recording.endedAt - recording.startedAt,
    actions: recording.actions.map((action, index) => ({
      actionId: `offline-${index + 1}`,
      moduleId: ticket.moduleId,
      revision: action.revision,
      atMs: action.at - recording.startedAt,
      payload: action.payload,
    })),
  };
}

function assertValidRecording(recording: OfflineRecording): void {
  const times = [recording.endedAt ?? recording.startedAt, ...recording.actions.map((action) => action.at)];
  if (!Number.isSafeInteger(recording.startedAt) || times.some((time) => !Number.isSafeInteger(time) || time < recording.startedAt)) {
    throw new OfflineResultError('INVALID_RECORDING', 'Recorded times must be integers at or after the round start');
  }
  const nonFinite = findNonFiniteNumber(recording.actions);
  if (nonFinite) {
    throw new OfflineResultError('NON_FINITE_NUMBER', `${nonFinite} is not a finite number`);
  }
}

export function claimOfflineResult(ticket: OfflineTicket, recording: OfflineRecording): OfflineClaim {
  assertValidRecording(recording);
  const result = runReplay(toReplay(ticket, recording));
  const rejectedIndex = result.actions.findIndex((action) => !action.accepted);
  if (rejectedIndex !== -1) {
    throw new OfflineResultError('INVALID_RECORDING', `Recorded action ${rejectedIndex} is not accepted by the engine`);
  }
  if ((result.status !== 'solved' && result.status !== 'failed') || result.endedAtMs === null) {
    throw new OfflineResultError('ROUND_NOT_FINISHED', 'Only a finished round can be exported');
  }
  return { status: result.status, elapsedMs: result.endedAtMs, strikes: result.strikes, scoreMs: result.scoreMs };
}

export function encodeOfflineResult(ticket: OfflineTicket, recording: OfflineRecording, claim: OfflineClaim): string {
  const replay = toReplay(ticket, recording);
  return JSON.stringify([
    OFFLINE_PAYLOAD_TAG,
    OFFLINE_PAYLOAD_VERSION,
    ticket.sessionId,
    ticket.token,
    ticket.engineVersion,
    replay.startedAt,
    replay.endAtMs,
    [claim.status, claim.elapsedMs, claim.strikes, claim.scoreMs],
    replay.actions.map((action) => [action.atMs, action.revision, action.payload]),
  ]);
}

export function payloadBytes(payload: string): number {
  return new TextEncoder().encode(payload).length;
}

export function createOfflineResultExport(
  ticket: OfflineTicket,
  recording: OfflineRecording,
  createdAtMs: number = Date.now(),
): OfflineResultExport {
  const claim = claimOfflineResult(ticket, recording);
  const payload = encodeOfflineResult(ticket, recording, claim);
  if (payload.length > MAX_OFFLINE_PAYLOAD_CHARS) {
    throw new OfflineResultError('PAYLOAD_TOO_LARGE', `The result is longer than ${MAX_OFFLINE_PAYLOAD_CHARS} characters`);
  }
  const bytes = payloadBytes(payload);
  return {
    sessionId: ticket.sessionId,
    payload,
    bytes,
    transport: bytes <= MAX_QR_PAYLOAD_BYTES ? 'qr' : 'manual',
    claim,
    createdAtMs,
  };
}

export async function saveOfflineResult(storage: OfflineStorage, result: OfflineResultExport): Promise<void> {
  const saved = await listOfflineResults(storage);
  await storage.saveConfig(OFFLINE_RESULTS_KEY, [...saved.filter((entry) => entry.sessionId !== result.sessionId), result]);
}

export async function listOfflineResults(storage: OfflineStorage): Promise<OfflineResultExport[]> {
  return (await storage.loadConfig<OfflineResultExport[]>(OFFLINE_RESULTS_KEY)) ?? [];
}

export async function removeOfflineResult(storage: OfflineStorage, sessionId: string): Promise<void> {
  const saved = await listOfflineResults(storage);
  await storage.saveConfig(OFFLINE_RESULTS_KEY, saved.filter((entry) => entry.sessionId !== sessionId));
}

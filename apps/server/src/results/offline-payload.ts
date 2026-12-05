export const OFFLINE_PAYLOAD_TAG = 'cxr';
export const OFFLINE_PAYLOAD_VERSION = 1;
export const MAX_OFFLINE_PAYLOAD_CHARS = 12_000;

export type ClaimedStatus = 'solved' | 'failed';

export interface OfflineClaim {
  readonly status: ClaimedStatus;
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly scoreMs: number | null;
}

export interface OfflinePayloadAction {
  readonly atMs: number;
  readonly revision: number;
  readonly payload: unknown;
}

export interface OfflineResultPayload {
  readonly sessionId: string;
  readonly token: string;
  readonly engineVersion: string;
  readonly startedAt: number;
  readonly endAtMs: number | null;
  readonly claim: OfflineClaim;
  readonly actions: readonly OfflinePayloadAction[];
}

export type OfflinePayloadErrorCode = 'PAYLOAD_TOO_LARGE' | 'INVALID_PAYLOAD' | 'UNSUPPORTED_PAYLOAD_VERSION';

export class OfflinePayloadError extends Error {
  constructor(
    readonly code: OfflinePayloadErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'OfflinePayloadError';
  }
}

function invalid(message: string): never {
  throw new OfflinePayloadError('INVALID_PAYLOAD', message);
}

function isText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function readClaim(value: unknown): OfflineClaim {
  if (!Array.isArray(value) || value.length !== 4) invalid('claim must be [status, elapsedMs, strikes, scoreMs]');
  const [status, elapsedMs, strikes, scoreMs] = value as unknown[];
  if ((status !== 'solved' && status !== 'failed') || !isTime(elapsedMs) || !isTime(strikes)
    || (scoreMs !== null && !isTime(scoreMs))) {
    invalid('claim has an invalid status, elapsedMs, strikes or scoreMs');
  }
  return { status, elapsedMs, strikes, scoreMs };
}

function readAction(value: unknown, index: number): OfflinePayloadAction {
  if (!Array.isArray(value) || value.length !== 3) invalid(`actions[${index}] must be [atMs, revision, payload]`);
  const [atMs, revision, payload] = value as unknown[];
  if (!isTime(atMs) || !isTime(revision)) invalid(`actions[${index}] needs non-negative integer atMs and revision`);
  return { atMs, revision, payload };
}

export function parseOfflinePayload(raw: unknown): OfflineResultPayload {
  if (typeof raw !== 'string' || !raw.trim()) invalid('payload must be a non-empty string');
  if (raw.length > MAX_OFFLINE_PAYLOAD_CHARS) {
    throw new OfflinePayloadError('PAYLOAD_TOO_LARGE', `payload is longer than ${MAX_OFFLINE_PAYLOAD_CHARS} characters`);
  }
  let value: unknown;
  try {
    value = JSON.parse(raw.trim());
  } catch {
    invalid('payload is not valid JSON');
  }
  if (!Array.isArray(value) || value[0] !== OFFLINE_PAYLOAD_TAG) invalid('payload is not a CodeOrXplode offline result');
  if (value[1] !== OFFLINE_PAYLOAD_VERSION) {
    throw new OfflinePayloadError('UNSUPPORTED_PAYLOAD_VERSION', `payload version must be ${OFFLINE_PAYLOAD_VERSION}`);
  }
  if (value.length !== 9) invalid('payload must have 9 fields');
  const [, , sessionId, token, engineVersion, startedAt, endAtMs, claim, actions] = value as unknown[];
  if (!isText(sessionId, 64) || !isText(token, 128) || !isText(engineVersion, 32)) {
    invalid('sessionId, token and engineVersion must be non-empty strings');
  }
  if (!isTime(startedAt) || (endAtMs !== null && !isTime(endAtMs))) invalid('startedAt and endAtMs must be integer milliseconds');
  if (!Array.isArray(actions)) invalid('actions must be an array');
  return {
    sessionId,
    token,
    engineVersion,
    startedAt,
    endAtMs,
    claim: readClaim(claim),
    actions: actions.map(readAction),
  };
}

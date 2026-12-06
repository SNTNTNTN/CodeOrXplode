export const MAX_CONTINUATION_ACTIONS = 300;

const MAX_ID_LENGTH = 64;

export interface OfflineActionInput {
  readonly actionId: string;
  readonly moduleId: string;
  readonly revision: number;
  readonly atMs: number;
  readonly payload: unknown;
}

export class ContinuationPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContinuationPayloadError';
  }
}

function readId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_ID_LENGTH) {
    throw new ContinuationPayloadError(`${field} must be a non-empty string of at most ${MAX_ID_LENGTH} characters`);
  }
  return value.trim();
}

function readInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ContinuationPayloadError(`${field} must be a non-negative integer`);
  }
  return value;
}

function readAction(value: unknown): OfflineActionInput {
  if (Array.isArray(value)) {
    const [actionId, moduleId, revision, atMs, payload] = value as unknown[];
    return readAction({ actionId, moduleId, revision, atMs, payload });
  }
  if (typeof value !== 'object' || value === null) {
    throw new ContinuationPayloadError('Each offline action must be an object');
  }
  const entry = value as Record<string, unknown>;
  return {
    actionId: readId(entry.actionId, 'actionId'),
    moduleId: readId(entry.moduleId, 'moduleId'),
    revision: readInteger(entry.revision, 'revision'),
    atMs: readInteger(entry.atMs, 'atMs'),
    payload: entry.payload ?? null,
  };
}

export function parseOfflineActions(value: unknown): OfflineActionInput[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_CONTINUATION_ACTIONS) {
    throw new ContinuationPayloadError(`actions must be a list of 1 to ${MAX_CONTINUATION_ACTIONS} offline actions`);
  }
  return value.map(readAction);
}

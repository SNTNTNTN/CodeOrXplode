import { inflateRawSync } from 'node:zlib';

export const CONTINUATION_PREFIX = 'cxo';
export const MAX_CONTINUATION_PAYLOAD_CHARS = 12_000;
export const MAX_CONTINUATION_ACTIONS = 300;

const MAX_ID_LENGTH = 64;
const MAX_INFLATED_BYTES = 64 * 1024;

export interface OfflineActionInput {
  readonly actionId: string;
  readonly moduleId: string;
  readonly revision: number;
  readonly atMs: number;
  readonly payload: unknown;
}

export interface ContinuationPayload {
  readonly sessionId: string;
  readonly actions: readonly OfflineActionInput[];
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

function decodeBody(version: string, encoded: string): unknown {
  const bytes = Buffer.from(encoded, 'base64url');
  if (bytes.length === 0) {
    throw new ContinuationPayloadError('The result code is empty');
  }
  let text: string;
  if (version === '1') {
    try {
      text = inflateRawSync(bytes, { maxOutputLength: MAX_INFLATED_BYTES }).toString('utf8');
    } catch {
      throw new ContinuationPayloadError('The result code could not be decompressed');
    }
  } else if (version === '0') {
    text = bytes.toString('utf8');
  } else {
    throw new ContinuationPayloadError('Unsupported result code version');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ContinuationPayloadError('The result code is not valid');
  }
}

export function isContinuationPayload(raw: unknown): boolean {
  return typeof raw === 'string' && extractCode(raw).startsWith(CONTINUATION_PREFIX);
}

function extractCode(raw: string): string {
  const trimmed = raw.trim();
  const marker = trimmed.lastIndexOf('#');
  const fragment = marker >= 0 ? trimmed.slice(marker + 1) : trimmed;
  return fragment.startsWith('import=') ? decodeURIComponent(fragment.slice('import='.length)) : fragment;
}

export function parseContinuationPayload(raw: unknown): ContinuationPayload {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new ContinuationPayloadError('payload must be a non-empty string');
  }
  if (raw.length > MAX_CONTINUATION_PAYLOAD_CHARS) {
    throw new ContinuationPayloadError('The result code is too large');
  }
  const code = extractCode(raw);
  const match = /^cxo([0-9]+)\.([A-Za-z0-9_-]+)$/.exec(code);
  if (!match) {
    throw new ContinuationPayloadError('This is not a CodeOrXplode round result code');
  }
  const decoded = decodeBody(match[1]!, match[2]!);
  if (typeof decoded !== 'object' || decoded === null) {
    throw new ContinuationPayloadError('The result code is not valid');
  }
  const { s, a } = decoded as Record<string, unknown>;
  return { sessionId: readId(s, 'sessionId'), actions: parseOfflineActions(a) };
}

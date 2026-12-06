import type { RoundSettings } from '@codeorxplode/game-engine';
import type { ReplayModuleId } from '@codeorxplode/game-engine/replay';
import type { OfflineStorage } from './storage.js';

export const OFFLINE_TICKET_KEY = 'offlineTicket';
export const OFFLINE_TICKETS_PATH = '/api/offline/tickets';

export interface OfflineTicket {
  readonly sessionId: string;
  readonly eventId?: string | null;
  readonly seed: string;
  readonly token: string;
  readonly engineVersion: string;
  readonly moduleId: ReplayModuleId;
  readonly settings: RoundSettings;
  readonly issuedAtMs: number;
}

export interface OfflineTicketRequest {
  readonly nickname: string;
  readonly eventId?: string;
  readonly participantId?: string;
  readonly moduleId?: ReplayModuleId;
  readonly difficulty?: string;
}

export class OfflineTicketError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'OfflineTicketError';
  }
}

export async function requestOfflineTicket(
  request: OfflineTicketRequest,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<OfflineTicket> {
  const response = await fetchImpl(OFFLINE_TICKETS_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const body = (await response.json().catch(() => ({}))) as { ticket?: OfflineTicket; message?: string };
  if (!response.ok || !body.ticket) {
    throw new OfflineTicketError(response.status, body.message ?? 'Could not get an offline ticket');
  }
  return body.ticket;
}

export async function saveOfflineTicket(storage: OfflineStorage, ticket: OfflineTicket): Promise<void> {
  await storage.saveConfig(OFFLINE_TICKET_KEY, ticket);
}

export async function loadOfflineTicket(storage: OfflineStorage): Promise<OfflineTicket | undefined> {
  return storage.loadConfig<OfflineTicket>(OFFLINE_TICKET_KEY);
}

export async function clearOfflineTicket(storage: OfflineStorage): Promise<void> {
  await storage.saveConfig(OFFLINE_TICKET_KEY, undefined);
}

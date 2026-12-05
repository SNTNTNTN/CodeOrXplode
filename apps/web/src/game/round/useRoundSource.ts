import { useEffect, useRef, useState } from 'react';
import {
  getOfflineReadiness,
  loadOfflineTicket,
  requestPersistentStorage,
  syncPendingOfflineResults,
  type OfflineReadiness,
  type OfflineStorage,
  type OfflineTicket,
} from '../../offline/index.js';
import { bootstrapRound, type BootstrapOptions, type RoundSource } from './round-bootstrap.js';
import { openRoundStorage, PLAYER_NICKNAME_KEY } from './round-storage.js';

export const DEFAULT_NICKNAME = 'Player';

export type RoundSourceState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly source: RoundSource }
  | { readonly status: 'error'; readonly message: string };

export type RoundSourceOptions = Omit<BootstrapOptions, 'storage' | 'nickname'> & { readonly nickname: string | null };

async function prepareRound(options: RoundSourceOptions): Promise<RoundSource> {
  const storage = await openRoundStorage();
  void requestPersistentStorage();
  void syncPendingOfflineResults(storage).catch(() => undefined);
  if (options.nickname) {
    await storage.saveConfig(PLAYER_NICKNAME_KEY, options.nickname);
  }
  const nickname = options.nickname ?? (await storage.loadConfig<string>(PLAYER_NICKNAME_KEY)) ?? DEFAULT_NICKNAME;
  return bootstrapRound({ ...options, storage, nickname });
}

export function useRoundSource(options: RoundSourceOptions): RoundSourceState {
  const [state, setState] = useState<RoundSourceState>({ status: 'loading' });
  const preparation = useRef<Promise<RoundSource> | null>(null);

  useEffect(() => {
    let cancelled = false;
    preparation.current ??= prepareRound(options);
    preparation.current.then(
      (source) => {
        if (!cancelled) setState({ status: 'ready', source });
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : 'The round could not be prepared' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

export interface OfflinePreparation {
  readonly readiness: OfflineReadiness | null;
  readonly ticket: OfflineTicket | null;
}

export function useOfflinePreparation(storage: OfflineStorage, ticketRequest: Promise<void> | null): OfflinePreparation {
  const [readiness, setReadiness] = useState<OfflineReadiness | null>(null);
  const [ticket, setTicket] = useState<OfflineTicket | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getOfflineReadiness().then((value) => {
      if (!cancelled) setReadiness(value);
    }, () => undefined);
    void (ticketRequest ?? Promise.resolve())
      .then(() => loadOfflineTicket(storage))
      .then((value) => {
        if (!cancelled) setTicket(value ?? null);
      }, () => undefined);
    return () => {
      cancelled = true;
    };
  }, [storage, ticketRequest]);

  return { readiness, ticket };
}

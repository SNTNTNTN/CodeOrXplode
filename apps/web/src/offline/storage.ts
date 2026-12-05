import type { OfflineRound } from './offline-round.js';

export const OFFLINE_DB_NAME = 'codeorxplode-offline';
export const OFFLINE_DB_VERSION = 1;

const ROUNDS = 'rounds';
const PENDING_ACTIONS = 'pendingActions';
const CONFIG = 'config';
const BY_SESSION = 'bySession';
const BY_ACTION_ID = 'byActionId';

export interface PendingAction {
  readonly sessionId: string;
  readonly actionId: string;
  readonly moduleId: string;
  readonly payload: unknown;
  readonly queuedAt: number;
}

export interface OfflineStorage {
  saveRound(record: OfflineRound): Promise<void>;
  loadRound(sessionId: string): Promise<OfflineRound | undefined>;
  listRounds(): Promise<OfflineRound[]>;
  deleteRound(sessionId: string): Promise<void>;
  enqueuePendingAction(action: PendingAction): Promise<boolean>;
  listPendingActions(sessionId: string): Promise<PendingAction[]>;
  removePendingAction(actionId: string): Promise<void>;
  saveConfig(key: string, value: unknown): Promise<void>;
  loadConfig<T>(key: string): Promise<T | undefined>;
  close(): void;
}

export interface OpenOfflineStorageOptions {
  readonly factory?: IDBFactory;
  readonly name?: string;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function upgrade(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(ROUNDS)) {
    db.createObjectStore(ROUNDS, { keyPath: 'sessionId' });
  }
  if (!db.objectStoreNames.contains(PENDING_ACTIONS)) {
    const pending = db.createObjectStore(PENDING_ACTIONS, { keyPath: 'sequence', autoIncrement: true });
    pending.createIndex(BY_SESSION, 'sessionId');
    pending.createIndex(BY_ACTION_ID, 'actionId', { unique: true });
  }
  if (!db.objectStoreNames.contains(CONFIG)) {
    db.createObjectStore(CONFIG, { keyPath: 'key' });
  }
}

export async function openOfflineStorage(options: OpenOfflineStorageOptions = {}): Promise<OfflineStorage> {
  const factory = options.factory ?? globalThis.indexedDB;
  if (!factory) {
    throw new Error('IndexedDB is not available in this browser');
  }
  const request = factory.open(options.name ?? OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
  request.onupgradeneeded = () => upgrade(request.result);
  const db = await requestToPromise(request);

  async function write(storeName: string, operation: (store: IDBObjectStore) => void): Promise<void> {
    const transaction = db.transaction(storeName, 'readwrite');
    operation(transaction.objectStore(storeName));
    await transactionDone(transaction);
  }

  function read<T>(storeName: string, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return requestToPromise(operation(db.transaction(storeName, 'readonly').objectStore(storeName)));
  }

  function stripSequence(stored: PendingAction & { sequence?: number }): PendingAction {
    const { sequence: _sequence, ...action } = stored;
    return action;
  }

  return {
    saveRound: (record) => write(ROUNDS, (store) => store.put(record)),
    loadRound: (sessionId) => read<OfflineRound | undefined>(ROUNDS, (store) => store.get(sessionId)),
    listRounds: () => read<OfflineRound[]>(ROUNDS, (store) => store.getAll()),
    deleteRound: (sessionId) => write(ROUNDS, (store) => store.delete(sessionId)),

    async enqueuePendingAction(action) {
      const transaction = db.transaction(PENDING_ACTIONS, 'readwrite');
      const store = transaction.objectStore(PENDING_ACTIONS);
      const existingKey = await requestToPromise(store.index(BY_ACTION_ID).getKey(action.actionId));
      if (existingKey === undefined) {
        store.add({ ...action });
      }
      await transactionDone(transaction);
      return existingKey === undefined;
    },

    async listPendingActions(sessionId) {
      const stored = await read<(PendingAction & { sequence: number })[]>(PENDING_ACTIONS, (store) =>
        store.index(BY_SESSION).getAll(sessionId),
      );
      return stored.sort((left, right) => left.sequence - right.sequence).map(stripSequence);
    },

    async removePendingAction(actionId) {
      const transaction = db.transaction(PENDING_ACTIONS, 'readwrite');
      const store = transaction.objectStore(PENDING_ACTIONS);
      const key = await requestToPromise(store.index(BY_ACTION_ID).getKey(actionId));
      if (key !== undefined) {
        store.delete(key);
      }
      await transactionDone(transaction);
    },

    saveConfig: (key, value) => write(CONFIG, (store) => store.put({ key, value })),

    async loadConfig<T>(key: string) {
      const entry = await read<{ key: string; value: T } | undefined>(CONFIG, (store) => store.get(key));
      return entry?.value;
    },

    close: () => db.close(),
  };
}

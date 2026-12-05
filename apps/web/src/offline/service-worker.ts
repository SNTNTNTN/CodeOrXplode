export type OfflineReadiness = 'unsupported' | 'insecure-context' | 'installing' | 'ready';

export interface OfflineReadinessEnvironment {
  readonly isSecureContext: boolean;
  readonly serviceWorker?: Pick<ServiceWorkerContainer, 'controller'>;
  readonly caches?: Pick<CacheStorage, 'keys'>;
}

const PRECACHE_PREFIX = 'workbox-precache';

function browserEnvironment(): OfflineReadinessEnvironment {
  return {
    isSecureContext: globalThis.isSecureContext ?? false,
    serviceWorker: globalThis.navigator?.serviceWorker,
    caches: globalThis.caches,
  };
}

export async function getOfflineReadiness(environment: OfflineReadinessEnvironment = browserEnvironment()): Promise<OfflineReadiness> {
  if (!environment.isSecureContext) return 'insecure-context';
  if (!environment.serviceWorker || !environment.caches) return 'unsupported';
  if (!environment.serviceWorker.controller) return 'installing';
  const cacheNames = await environment.caches.keys();
  return cacheNames.some((name) => name.startsWith(PRECACHE_PREFIX)) ? 'ready' : 'installing';
}

export async function requestPersistentStorage(storage: Pick<StorageManager, 'persist'> | undefined = globalThis.navigator?.storage): Promise<boolean> {
  if (!storage?.persist) return false;
  try {
    return await storage.persist();
  } catch {
    return false;
  }
}

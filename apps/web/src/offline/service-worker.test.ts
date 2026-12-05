import { describe, expect, it } from 'vitest';
import { getOfflineReadiness, requestPersistentStorage } from './service-worker.js';

const controller = {} as ServiceWorker;

function cachesWith(...names: string[]) {
  return { keys: async () => names };
}

describe('getOfflineReadiness', () => {
  it('reports an insecure context first, since service workers need HTTPS or localhost', async () => {
    expect(await getOfflineReadiness({ isSecureContext: false, serviceWorker: { controller }, caches: cachesWith() })).toBe(
      'insecure-context',
    );
  });

  it('reports missing browser support', async () => {
    expect(await getOfflineReadiness({ isSecureContext: true })).toBe('unsupported');
  });

  it('waits for the service worker to control the page and fill the precache', async () => {
    expect(await getOfflineReadiness({ isSecureContext: true, serviceWorker: { controller: null }, caches: cachesWith() })).toBe(
      'installing',
    );
    expect(await getOfflineReadiness({ isSecureContext: true, serviceWorker: { controller }, caches: cachesWith('other') })).toBe(
      'installing',
    );
    expect(
      await getOfflineReadiness({
        isSecureContext: true,
        serviceWorker: { controller },
        caches: cachesWith('workbox-precache-v2-https://booth.local/'),
      }),
    ).toBe('ready');
  });
});

describe('requestPersistentStorage', () => {
  it('returns the browser answer and false when unavailable or failing', async () => {
    expect(await requestPersistentStorage({ persist: async () => true })).toBe(true);
    expect(await requestPersistentStorage(undefined)).toBe(false);
    expect(await requestPersistentStorage({ persist: async () => Promise.reject(new Error('denied')) })).toBe(false);
  });
});

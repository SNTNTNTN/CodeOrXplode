export interface StoredAdminToken {
  readonly token: string;
  readonly expiresAtMs: number;
}

const AUTH_CHANNEL_NAME = 'codeorxplode.admin.auth';
const EXPIRED_COOKIE_ATTRIBUTES = 'Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0';

function isSecureOrigin(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'https:';
}

function readCookieValue(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) {
    return null;
  }
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function expireCookieAtPath(encodedName: string, path: string): void {
  const secureFlag = isSecureOrigin() ? '; Secure' : '';
  document.cookie = `${encodedName}=; path=${path}; ${EXPIRED_COOKIE_ATTRIBUTES}; SameSite=Lax${secureFlag}`;
  if (!secureFlag) {
    document.cookie = `${encodedName}=; path=${path}; ${EXPIRED_COOKIE_ATTRIBUTES}; SameSite=Lax; Secure`;
  }
}

function clearCookieValue(name: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const encodedName = encodeURIComponent(name);
  expireCookieAtPath(encodedName, '/');
  if (typeof window !== 'undefined' && window.location.pathname && window.location.pathname !== '/') {
    expireCookieAtPath(encodedName, window.location.pathname);
  }
}

function writeCookieValue(name: string, value: string | null): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (value === null) {
    clearCookieValue(name);
    return;
  }
  const secureFlag = isSecureOrigin() ? '; Secure' : '';
  const encodedName = encodeURIComponent(name);
  document.cookie = `${encodedName}=${encodeURIComponent(value)}; path=/; SameSite=Lax${secureFlag}`;
}

function removeLegacySessionStorageValue(name: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    window.sessionStorage.removeItem(name);
  } catch {
    return;
  }
}

function parseTokenPayload(raw: string | null): StoredAdminToken | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAdminToken>;
    if (typeof parsed.token !== 'string' || typeof parsed.expiresAtMs !== 'number') {
      return null;
    }
    if (!Number.isFinite(parsed.expiresAtMs) || parsed.expiresAtMs <= Date.now()) {
      return null;
    }
    return { token: parsed.token, expiresAtMs: parsed.expiresAtMs };
  } catch {
    return null;
  }
}

function broadcastAuthChange(storageKey: string, authenticated: boolean): void {
  try {
    if (typeof BroadcastChannel === 'undefined') {
      return;
    }
    const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.postMessage({ storageKey, authenticated });
    channel.close();
  } catch {
    return;
  }
}

export function readStoredAdminToken(storageKey: string): StoredAdminToken | null {
  removeLegacySessionStorageValue(storageKey);
  const cookieRaw = readCookieValue(storageKey);
  const fromCookie = parseTokenPayload(cookieRaw);
  if (fromCookie) {
    return fromCookie;
  }
  if (cookieRaw !== null) {
    clearCookieValue(storageKey);
  }
  return null;
}

export function writeStoredAdminToken(storageKey: string, value: StoredAdminToken | null): void {
  const serialized = value ? JSON.stringify(value) : null;
  writeCookieValue(storageKey, serialized);
  removeLegacySessionStorageValue(storageKey);
  broadcastAuthChange(storageKey, value !== null);
}

export function clearStoredAdminToken(storageKey: string): void {
  writeStoredAdminToken(storageKey, null);
}

export function subscribeAdminAuthChanges(listener: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.addEventListener('message', listener);
    }
  } catch {
    channel = null;
  }

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      listener();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('focus', listener);
    window.addEventListener('storage', listener);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    if (channel) {
      channel.removeEventListener('message', listener);
      channel.close();
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', listener);
      window.removeEventListener('storage', listener);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}

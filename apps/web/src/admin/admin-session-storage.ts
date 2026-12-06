export interface StoredAdminToken {
  readonly token: string;
  readonly expiresAtMs: number;
}

const AUTH_CHANNEL_NAME = 'codeorxplode.admin.auth';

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

function writeCookieValue(name: string, value: string | null): void {
  if (typeof document === 'undefined') {
    return;
  }
  const secureFlag =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  const encodedName = encodeURIComponent(name);
  if (value === null) {
    document.cookie = `${encodedName}=; path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
    return;
  }
  document.cookie = `${encodedName}=${encodeURIComponent(value)}; path=/; SameSite=Lax${secureFlag}`;
}

function readSessionStorageValue(name: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    return window.sessionStorage.getItem(name);
  } catch {
    return null;
  }
}

function writeSessionStorageValue(name: string, value: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    if (value === null) {
      window.sessionStorage.removeItem(name);
      return;
    }
    window.sessionStorage.setItem(name, value);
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
  const cookieRaw = readCookieValue(storageKey);
  const fromCookie = parseTokenPayload(cookieRaw);
  if (fromCookie) {
    return fromCookie;
  }
  if (cookieRaw !== null) {
    writeCookieValue(storageKey, null);
  }

  const sessionRaw = readSessionStorageValue(storageKey);
  const fromSession = parseTokenPayload(sessionRaw);
  if (fromSession) {
    writeCookieValue(storageKey, JSON.stringify(fromSession));
    return fromSession;
  }
  if (sessionRaw !== null) {
    writeSessionStorageValue(storageKey, null);
  }

  return null;
}

export function writeStoredAdminToken(storageKey: string, value: StoredAdminToken | null): void {
  const serialized = value ? JSON.stringify(value) : null;
  writeCookieValue(storageKey, serialized);
  writeSessionStorageValue(storageKey, serialized);
  broadcastAuthChange(storageKey, value !== null);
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

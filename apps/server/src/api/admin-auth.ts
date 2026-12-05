import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface AdminAuthOptions {
  password?: string;
  secret?: string;
  tokenTtlMs?: number;
  maxFailedLogins?: number;
  failedLoginWindowMs?: number;
  now?: () => number;
}

export type LoginResult =
  | { readonly ok: true; readonly token: string; readonly expiresAtMs: number }
  | { readonly ok: false; readonly reason: 'disabled' | 'invalid' }
  | { readonly ok: false; readonly reason: 'rate-limited'; readonly retryAfterMs: number };

interface FailedLogins {
  count: number;
  firstAt: number;
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function createAdminAuth(options: AdminAuthOptions = {}) {
  const password = options.password || undefined;
  const secret = options.secret || randomBytes(32).toString('hex');
  const tokenTtlMs = options.tokenTtlMs ?? 2 * 60 * 60 * 1000;
  const maxFailedLogins = options.maxFailedLogins ?? 5;
  const failedLoginWindowMs = options.failedLoginWindowMs ?? 15 * 60 * 1000;
  const now = options.now ?? Date.now;
  const failures = new Map<string, FailedLogins>();

  function sign(payload: string): string {
    return createHmac('sha256', secret).update(payload).digest('base64url');
  }

  function issueToken(): { token: string; expiresAtMs: number } {
    const expiresAtMs = now() + tokenTtlMs;
    const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: expiresAtMs })).toString('base64url');
    return { token: `${payload}.${sign(payload)}`, expiresAtMs };
  }

  function activeFailures(clientKey: string): FailedLogins | undefined {
    const entry = failures.get(clientKey);
    if (entry && now() - entry.firstAt >= failedLoginWindowMs) {
      failures.delete(clientKey);
      return undefined;
    }
    return entry;
  }

  function login(attempt: unknown, clientKey: string): LoginResult {
    if (!password) return { ok: false, reason: 'disabled' };

    const entry = activeFailures(clientKey);
    if (entry && entry.count >= maxFailedLogins) {
      return { ok: false, reason: 'rate-limited', retryAfterMs: entry.firstAt + failedLoginWindowMs - now() };
    }

    if (typeof attempt === 'string' && sameSecret(attempt, password)) {
      failures.delete(clientKey);
      return { ok: true, ...issueToken() };
    }

    if (entry) {
      entry.count += 1;
    } else {
      failures.set(clientKey, { count: 1, firstAt: now() });
    }
    return { ok: false, reason: 'invalid' };
  }

  function verify(token: unknown): boolean {
    if (!password || typeof token !== 'string') return false;
    const [payload, signature, ...rest] = token.split('.');
    if (!payload || !signature || rest.length > 0 || !sameSecret(signature, sign(payload))) return false;
    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: unknown; exp?: unknown };
      return claims.role === 'admin' && typeof claims.exp === 'number' && claims.exp > now();
    } catch {
      return false;
    }
  }

  return { login, verify, enabled: password !== undefined };
}

export type AdminAuth = ReturnType<typeof createAdminAuth>;

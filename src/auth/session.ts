import type { Role } from '../api/types';

export interface Session {
  token: string;
  username: string;
  userId: number;
  role: Role;
  /** By this computer's clock, in milliseconds. */
  expiresAt: number;
}

const STORAGE_KEY = 'support-portal.session';

/**
 * Reads what the login token says about its owner. This only decides what to show. The API checks
 * the token's signature and enforces every rule itself.
 */
export function sessionFromToken(token: string, username: string, now = Date.now()): Session {
  const claims = decodeClaims(token);
  const userId = Number(claims.sub);
  const { role, iat, exp } = claims;
  if (!Number.isInteger(userId) || (role !== 'agent' && role !== 'admin')) {
    throw new Error('The login token does not name a user and role');
  }
  if (typeof iat !== 'number' || typeof exp !== 'number') {
    throw new Error('The login token has no lifetime');
  }
  // Counted from now rather than read as a time of day, so a wrong clock on this computer cannot
  // end the session early or late.
  return { token, username, userId, role, expiresAt: now + (exp - iat) * 1000 };
}

function decodeClaims(token: string): Record<string, unknown> {
  const payload = (token.split('.')[1] ?? '').replaceAll('-', '+').replaceAll('_', '/');
  return JSON.parse(atob(payload)) as Record<string, unknown>;
}

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.token === 'string' &&
    typeof s.username === 'string' &&
    typeof s.userId === 'number' &&
    (s.role === 'agent' || s.role === 'admin') &&
    typeof s.expiresAt === 'number'
  );
}

/** Session storage survives a refresh and is dropped when the tab closes (docs/adr/0001). */
export function loadSession(now = Date.now()): Session | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    if (isSession(value) && value.expiresAt > now) return value;
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked or its content is damaged. Either way, nobody is logged in.
  }
  return null;
}

export function saveSession(session: Session | null): void {
  try {
    if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked. The login still works until the page is refreshed.
  }
}

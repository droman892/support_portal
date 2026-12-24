import { describe, expect, it } from 'vitest';

import { makeToken } from '../test/render-app';
import { loadSession, saveSession, sessionFromToken } from './session';

describe('sessionFromToken', () => {
  it('reads who the user is and counts the lifetime from now', () => {
    const session = sessionFromToken(makeToken({ id: 3, role: 'admin' }), 'ada', 5_000);
    expect(session).toMatchObject({ userId: 3, role: 'admin', username: 'ada' });
    expect(session.expiresAt).toBe(5_000 + 3_600_000);
  });

  it('refuses a token without a known role', () => {
    const token = `h.${btoa(JSON.stringify({ sub: '1', role: 'owner', iat: 1, exp: 2 }))}.s`;
    expect(() => sessionFromToken(token, 'ada')).toThrow('role');
  });
});

describe('loadSession', () => {
  it('returns a saved session until it expires', () => {
    saveSession(sessionFromToken(makeToken(), 'ada', 0));
    expect(loadSession(3_599_999)?.username).toBe('ada');
    expect(loadSession(3_600_000)).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });

  it('ignores damaged storage', () => {
    sessionStorage.setItem('support-portal.session', '{"token":');
    expect(loadSession()).toBeNull();
    sessionStorage.setItem('support-portal.session', '{"token":"only"}');
    expect(loadSession()).toBeNull();
  });
});

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { createApiClient } from '../api/client';
import type { TokenResponse } from '../api/types';
import { AuthContext, type Auth } from './auth-context';
import { loadSession, saveSession, sessionFromToken, type Session } from './session';

interface State {
  session: Session | null;
  ended: Auth['ended'];
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [{ session, ended }, setState] = useState<State>(() => ({
    session: loadSession(),
    ended: null,
  }));

  useEffect(() => saveSession(session), [session]);

  // Names the token it ends, so a late answer to an old request cannot log out a newer login.
  const expire = useCallback((token: string) => {
    setState((state) =>
      state.session?.token === token ? { session: null, ended: 'expired' } : state,
    );
  }, []);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => expire(session.token), session.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [session, expire]);

  const token = session?.token;
  const api = useMemo(
    () =>
      token ? createApiClient({ token, onUnauthorized: () => expire(token) }) : createApiClient(),
    [token, expire],
  );

  const login = useCallback(async (username: string, password: string) => {
    const answer = await createApiClient()<TokenResponse>('/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    setState({ session: sessionFromToken(answer.access_token, username), ended: null });
  }, []);

  const logout = useCallback(() => setState({ session: null, ended: 'logout' }), []);

  const endAfterNewPassword = useCallback(
    () => setState({ session: null, ended: 'new-password' }),
    [],
  );

  const auth = useMemo<Auth>(
    () => ({ session, ended, api, login, logout, endAfterNewPassword }),
    [session, ended, api, login, logout, endAfterNewPassword],
  );
  return <AuthContext value={auth}>{children}</AuthContext>;
}

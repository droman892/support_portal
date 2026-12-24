import { createContext, useContext } from 'react';

import type { ApiClient } from '../api/client';
import type { Session } from './session';

export interface Auth {
  session: Session | null;
  /** How the last session ended, or null before the first login on this page. */
  ended: 'expired' | 'logout' | 'new-password' | null;
  api: ApiClient;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  /** Ends a session whose password was changed, because the API no longer accepts its token. */
  endAfterNewPassword: () => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider above it');
  return auth;
}

/** The logged-in user's session, for screens behind RequireLogin. */
export function useSession(): Session {
  const { session } = useAuth();
  if (!session) throw new Error('useSession needs a logged-in user');
  return session;
}

import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';

import type { Role } from '../api/types';
import { App } from '../App';
import { saveSession, sessionFromToken } from '../auth/session';

/** An unsigned token with the same claims ticket_service issues. */
export function makeToken({ id = 7, role = 'agent', lifetime = 3600 } = {}): string {
  const claims = { sub: String(id), role, ver: 0, iat: 1000, exp: 1000 + lifetime };
  return `header.${btoa(JSON.stringify(claims))}.signature`;
}

export function logInAs(user: { id?: number; role?: Role; username?: string } = {}): string {
  const token = makeToken(user);
  saveSession(sessionFromToken(token, user.username ?? 'sam'));
  return token;
}

/** The whole app at an address, with `address()` for where it is now. */
export function renderApp(path = '/') {
  let current = '';
  function Address() {
    const { pathname, search } = useLocation();
    current = pathname + search;
    return null;
  }
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Address />
    </MemoryRouter>,
  );
  return { user, address: () => current };
}

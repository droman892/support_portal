import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { logInAs, makeToken, renderApp } from '../test/render-app';
import { server } from '../test/server';

afterEach(() => vi.useRealTimers());

const refuse = (status: number, headers?: Record<string, string>) =>
  http.post('*/api/auth/login', () =>
    HttpResponse.json({ detail: 'refused' }, { status, headers: headers ?? {} }),
  );

async function fillIn(user: ReturnType<typeof renderApp>['user']) {
  await user.type(screen.getByLabelText('Username'), 'sam');
  await user.type(screen.getByLabelText('Password'), 'correct horse');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('login', () => {
  it('sends the user to the page they first asked for', async () => {
    server.use(
      http.post('*/api/auth/login', async ({ request }) => {
        expect(await request.json()).toEqual({ username: 'sam', password: 'correct horse' });
        return HttpResponse.json({ access_token: makeToken(), token_type: 'bearer' });
      }),
    );
    const { user, address } = renderApp('/nowhere?x=1');
    expect(address()).toBe('/login');
    await fillIn(user);
    expect(await screen.findByText('sam')).toBeInTheDocument();
    expect(address()).toBe('/nowhere?x=1');
  });

  it('does not say whether the username or the password was wrong', async () => {
    server.use(refuse(401));
    const { user } = renderApp('/login');
    await fillIn(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The username or password is wrong.',
    );
  });

  it('says how long to wait after too many attempts', async () => {
    server.use(refuse(429, { 'retry-after': '600' }));
    const { user } = renderApp('/login');
    await fillIn(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 10 minutes.');
  });

  it('lets the user try again when the server cannot be reached', async () => {
    server.use(http.post('*/api/auth/login', () => HttpResponse.error()));
    const { user } = renderApp('/login');
    await fillIn(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('did not answer');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });
});

describe('the end of a session', () => {
  it('logs out, forgets the token and does not remember the page', async () => {
    logInAs();
    const { user, address } = renderApp('/nowhere');
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(address()).toBe('/login');
    expect(sessionStorage).toHaveLength(0);
    expect(screen.queryByText(/session ended/)).not.toBeInTheDocument();
  });

  it('returns to the login page with a reason when the 60 minutes are over', async () => {
    vi.useFakeTimers();
    logInAs();
    const { address } = renderApp('/nowhere');
    expect(address()).toBe('/nowhere');
    await act(() => vi.advanceTimersByTimeAsync(3_600_000));
    expect(address()).toBe('/login');
    expect(screen.getByRole('status')).toHaveTextContent('Your session ended');
  });

  it('names the page in the browser tab', async () => {
    renderApp('/login');
    await waitFor(() => expect(document.title).toBe('Log in | Support Portal'));
  });
});

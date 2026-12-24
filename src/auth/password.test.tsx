import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { logInAs, renderApp } from '../test/render-app';
import { server } from '../test/server';
import { checkNewPassword } from './password-rules';

type User = ReturnType<typeof renderApp>['user'];
let sent: unknown[] = [];
beforeEach(() => {
  sent = [];
});

function answer(path: string, status: number, body?: object, headers?: Record<string, string>) {
  server.use(
    http.post(`*/api/auth/${path}`, async ({ request }) => {
      sent.push(await request.json());
      return body
        ? HttpResponse.json(body, { status, headers: headers ?? {} })
        : new HttpResponse(null, { status });
    }),
  );
}

async function typeNewPassword(user: User, password: string, repeat = password) {
  await user.type(screen.getByLabelText('New password'), password);
  await user.type(screen.getByLabelText('New password again'), repeat);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

it('checks a new password the way the API does', () => {
  expect(checkNewPassword('12345678', '12345678')).toEqual({});
  expect(checkNewPassword('1234567', '1234567')).toHaveProperty('password');
  expect(checkNewPassword('é'.repeat(36), 'é'.repeat(36))).toEqual({});
  expect(checkNewPassword('é'.repeat(37), 'é'.repeat(37))).toHaveProperty('password');
  expect(checkNewPassword('12345678', '12345679')).toHaveProperty('repeat');
});

describe('changing a password', () => {
  it('logs the user out and asks for the new one', async () => {
    answer('change-password', 204);
    logInAs();
    const { user, address } = renderApp('/password');
    await user.type(screen.getByLabelText('Current password'), 'old password');
    await typeNewPassword(user, 'new password');
    expect(await screen.findByText(/Log in with the new one/)).toBeInTheDocument();
    expect(address()).toBe('/login');
    expect(sent).toEqual([{ current_password: 'old password', new_password: 'new password' }]);
    expect(sessionStorage).toHaveLength(0);
  });

  it('says when the current password is wrong', async () => {
    answer('change-password', 400, { detail: 'Current password is incorrect' });
    logInAs();
    const { user } = renderApp('/password');
    await user.type(screen.getByLabelText('Current password'), 'wrong');
    await typeNewPassword(user, 'new password');
    expect(await screen.findByText('This is not your current password')).toBeInTheDocument();
  });

  it('says how long to wait after too many tries', async () => {
    answer('change-password', 429, { detail: 'x' }, { 'retry-after': '120' });
    logInAs();
    const { user } = renderApp('/password');
    await user.type(screen.getByLabelText('Current password'), 'wrong');
    await typeNewPassword(user, 'new password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 2 minutes.');
  });

  it('sends nothing until every box is right', async () => {
    logInAs();
    const { user } = renderApp('/password');
    await typeNewPassword(user, 'short', 'other');
    expect(screen.getByLabelText('Current password')).toBeInvalid();
    expect(screen.getByLabelText('New password')).toBeInvalid();
    expect(screen.getByLabelText('New password again')).toBeInvalid();
    expect(sent).toEqual([]);
  });
});

describe('a forgotten password', () => {
  it('gives the same answer whether or not the address has an account', async () => {
    answer('password-reset/request', 202, { detail: 'x' });
    const { user } = renderApp('/login');
    await user.click(screen.getByRole('link', { name: 'Forgot your password?' }));
    await user.type(screen.getByLabelText('Email address'), 'sam@example.com');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/If an account uses that address/)).toBeInTheDocument();
    expect(sent).toEqual([{ email: 'sam@example.com' }]);
    expect(screen.getByRole('link', { name: 'Enter the code' })).toHaveAttribute(
      'href',
      '/reset-password',
    );
  });

  it('asks for a full address', async () => {
    answer('password-reset/request', 422, { detail: 'x', errors: [] });
    const { user } = renderApp('/forgot-password');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(screen.getByLabelText('Email address')).toBeInvalid();
    expect(sent).toEqual([]);
    await user.type(screen.getByLabelText('Email address'), 'sam');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Enter a full email address')).toBeInTheDocument();
  });

  it('changes the password with a code', async () => {
    answer('password-reset/confirm', 204);
    const { user, address } = renderApp('/reset-password');
    await user.type(screen.getByLabelText('Code from the email'), ' abc123 ');
    await typeNewPassword(user, 'new password');
    expect(await screen.findByText(/Log in with the new one/)).toBeInTheDocument();
    expect(address()).toBe('/login');
    expect(sent).toEqual([{ code: 'abc123', new_password: 'new password' }]);
  });

  it('says when a code no longer works', async () => {
    answer('password-reset/confirm', 400, { detail: 'Invalid or expired reset code' });
    const { user } = renderApp('/reset-password');
    await user.type(screen.getByLabelText('Code from the email'), 'old');
    await typeNewPassword(user, 'new password');
    expect(await screen.findByText(/wrong, used or expired/)).toBeInTheDocument();
  });
});

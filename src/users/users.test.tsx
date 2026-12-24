import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import type { User } from '../api/types';
import { logInAs, renderApp } from '../test/render-app';
import { server } from '../test/server';

const make = (part: Partial<User>): User => ({
  id: 1,
  username: 'root',
  email: 'root@example.com',
  role: 'admin',
  is_active: true,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  ...part,
});

let users: User[];
let sent: unknown[] = [];

beforeEach(() => {
  sent = [];
  users = [make({}), make({ id: 8, username: 'priya', email: 'priya@example.com', role: 'agent' })];
  server.use(
    http.get('*/api/users', () => HttpResponse.json(users)),
    http.patch('*/api/users/8', async ({ request }) => {
      const body = (await request.json()) as Partial<User>;
      sent.push(body);
      users = users.map((user) => (user.id === 8 ? { ...user, ...body } : user));
      return HttpResponse.json(users[1]);
    }),
  );
});

const asAdmin = () => logInAs({ id: 1, role: 'admin', username: 'root' });
const click = (user: ReturnType<typeof renderApp>['user'], name: string) =>
  user.click(screen.getByRole('button', { name }));

describe('access to user management', () => {
  it('is explained, not offered, to an agent', () => {
    logInAs();
    renderApp('/users');
    expect(screen.getByRole('heading', { name: 'For admins only' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('lists every account for an admin, in name order', async () => {
    users.push(make({ id: 9, username: 'adam', role: 'agent', is_active: false }));
    asAdmin();
    renderApp('/users');
    const table = await screen.findByRole('table');
    expect(
      within(table)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['adam', 'priya', 'root']);
    expect(screen.getByRole('row', { name: /adam/ })).toHaveTextContent('Deactivated');
  });
});

describe('creating a user', () => {
  async function fillIn(user: ReturnType<typeof renderApp>['user']) {
    await user.type(screen.getByLabelText('Username'), 'lee');
    await user.type(screen.getByLabelText('Email address'), 'lee@example.com');
    await user.type(screen.getByLabelText('New password'), 'a good password');
    await user.type(screen.getByLabelText('New password again'), 'a good password');
    await click(user, 'Create user');
  }

  it('opens the new account', async () => {
    server.use(
      http.post('*/api/users', async ({ request }) => {
        sent.push(await request.json());
        const created = make({ id: 10, username: 'lee', role: 'agent' });
        users.push(created);
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    asAdmin();
    const { user } = renderApp('/users/new');
    await fillIn(user);
    expect(await screen.findByRole('heading', { name: 'lee' })).toBeInTheDocument();
    expect(screen.getByText(/User created/)).toBeInTheDocument();
    expect(sent).toEqual([
      { username: 'lee', email: 'lee@example.com', role: 'agent', password: 'a good password' },
    ]);
  });

  it('says beside the box when a username is taken', async () => {
    server.use(
      http.post('*/api/users', () =>
        HttpResponse.json(
          { detail: 'username already exists', errors: [{ field: 'username', value: 'lee' }] },
          { status: 409 },
        ),
      ),
    );
    asAdmin();
    const { user } = renderApp('/users/new');
    await fillIn(user);
    await screen.findByRole('alert');
    expect(screen.getByLabelText('Username')).toHaveAccessibleDescription(/This username is taken/);
  });

  it('names every missing field at once', async () => {
    asAdmin();
    const { user } = renderApp('/users/new');
    await click(user, 'Create user');
    for (const label of ['Username', 'Email address', 'New password']) {
      expect(screen.getByLabelText(label)).toBeInvalid();
    }
  });
});

describe('changing a user', () => {
  it('sends only what changed', async () => {
    asAdmin();
    const { user } = renderApp('/users/8');
    await user.selectOptions(await screen.findByLabelText('Role'), 'Admin');
    await click(user, 'Save details');
    expect(await screen.findByText('Details saved.')).toBeInTheDocument();
    expect(sent).toEqual([{ role: 'admin' }]);
  });

  it('asks before it deactivates someone, and can bring them back', async () => {
    asAdmin();
    const { user } = renderApp('/users/8');
    await user.click(await screen.findByRole('button', { name: 'Deactivate' }));
    expect(screen.getByText(/Their tickets stay assigned/)).toBeInTheDocument();
    expect(sent).toEqual([]);
    await click(user, 'Deactivate priya');
    await user.click(await screen.findByRole('button', { name: 'Reactivate' }));
    expect(await screen.findByText(/User reactivated/)).toBeInTheDocument();
    expect(sent).toEqual([{ is_active: false }, { is_active: true }]);
  });

  it('sets a password and clears the boxes', async () => {
    asAdmin();
    const { user } = renderApp('/users/8');
    await user.type(await screen.findByLabelText('New password'), 'a good password');
    await user.type(screen.getByLabelText('New password again'), 'a good password');
    await click(user, 'Set password');
    expect(await screen.findByText(/Password set/)).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(sent).toEqual([{ password: 'a good password' }]);
  });

  it("shows the API's reason for a refusal", async () => {
    server.use(
      http.patch('*/api/users/8', () =>
        HttpResponse.json(
          { detail: 'At least one active admin must remain', errors: [] },
          { status: 409 },
        ),
      ),
    );
    asAdmin();
    const { user } = renderApp('/users/8');
    await user.selectOptions(await screen.findByLabelText('Role'), 'Admin');
    await click(user, 'Save details');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not saved. At least one active admin must remain.',
    );
  });

  it('keeps an admin from locking themselves out', async () => {
    asAdmin();
    renderApp('/users/1');
    expect(await screen.findByText(/This is your account/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Role')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
  });

  it('says when nobody is at the address', async () => {
    asAdmin();
    renderApp('/users/99');
    expect(await screen.findByRole('heading', { name: 'User not found' })).toBeInTheDocument();
  });
});

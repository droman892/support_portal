// The main paths of the staff side against a real ticket_service. Set API_PROXY_TARGET,
// LIVE_ADMIN_USERNAME and LIVE_ADMIN_PASSWORD (see README.md).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const API = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000';
const ADMIN = {
  username: process.env.LIVE_ADMIN_USERNAME ?? '',
  password: process.env.LIVE_ADMIN_PASSWORD ?? '',
};
const run = Date.now().toString(36);
const password = `agent-${run}-pass`;
const agent = { username: `agent-${run}`, password };
const otherAgent = { username: `other-${run}`, password };

async function createAgents(request: APIRequestContext) {
  const login = await request.post(`${API}/auth/login`, { data: ADMIN });
  expect(login.ok(), 'the admin in LIVE_ADMIN_USERNAME can log in').toBe(true);
  const { access_token: token } = (await login.json()) as { access_token: string };
  for (const { username } of [agent, otherAgent]) {
    const created = await request.post(`${API}/users`, {
      headers: { authorization: `Bearer ${token}` },
      data: { username, password, email: `${username}@example.com`, role: 'agent' },
    });
    expect(created.status()).toBe(201);
  }
}

async function logIn(page: Page, user: { username: string; password: string }) {
  await page.getByLabel('Username').fill(user.username);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test.beforeAll(({ request }) => createAgents(request));

test('a ticket goes from arrival to closing', async ({ page }) => {
  const number = String(Math.floor(100_000_000 + Math.random() * 900_000_000));
  const customer = `Customer ${run}`;

  await test.step('an admin creates it', async () => {
    await page.goto('/tickets/new');
    await logIn(page, ADMIN);
    await page.getByLabel('Ticket number').fill(number);
    await page.getByLabel('Customer').fill(customer);
    await page.getByLabel('Hours').fill('1.5');
    await press(page, 'Create ticket');
    await expect(page.getByRole('heading', { name: `Ticket ${number}` })).toBeVisible();
    await expect(page.getByText('Ticket created.')).toBeVisible();
  });

  await test.step('the same number is refused, with a link to the first ticket', async () => {
    const address = page.url();
    await page.goto('/tickets/new');
    await page.getByLabel('Ticket number').fill(number);
    await page.getByLabel('Customer').fill(customer);
    await page.getByLabel('Hours').fill('2');
    await press(page, 'Create ticket');
    await page.getByRole('link', { name: 'Open it' }).click();
    await expect(page).toHaveURL(address);
  });

  await test.step('the admin assigns it', async () => {
    await page.getByLabel('Agent').selectOption(agent.username);
    await press(page, 'Save assignment');
    await expect(page.getByText(`Assigned to ${agent.username}.`)).toBeVisible();
  });
  const ticketAddress = new URL(page.url()).pathname;
  await press(page, 'Log out');

  await test.step('another agent can look but not change it', async () => {
    await page.goto(ticketAddress);
    await logIn(page, otherAgent);
    await expect(page.getByText('Only the assigned agent or an admin can change')).toBeVisible();
    await press(page, 'Log out');
  });

  await test.step('the assigned agent finds it in the list and works on it', async () => {
    await logIn(page, agent);
    await page.getByLabel('Assigned to').selectOption(`${agent.username} (you)`);
    await expect(page.getByText('1 to 1 of 1 ticket')).toBeVisible();
    await page.getByRole('link', { name: number }).click();
    for (const status of ['Open', 'On hold', 'In progress']) {
      await press(page, status);
      await expect(page.getByText(`Moved to ${status}.`)).toBeVisible();
    }
    await press(page, 'Edit details');
    await page.getByLabel('Hours').fill('3.5');
    await page.getByLabel('Priority').selectOption('High');
    await press(page, 'Save details');
    await expect(page.getByText('Details saved.')).toBeVisible();
    await expect(page.getByText('3.5', { exact: true })).toBeVisible();
  });

  await test.step('the customer rejects the first fix and accepts the second', async () => {
    await press(page, 'Resolved');
    await press(page, 'No, still a problem');
    await page.getByLabel('What still fails?').fill('Still offline after a restart');
    await press(page, 'Send back to work');
    await expect(page.getByText('Moved back to In progress.')).toBeVisible();
    await press(page, 'Resolved');
    await press(page, 'Yes, it worked');
    await press(page, 'Close the ticket');
    await expect(page.getByText('Ticket closed.')).toBeVisible();
    await expect(page.getByText('nothing on it can change')).toBeVisible();
  });

  await test.step('the summary counts it and leads back to it', async () => {
    await page.goto(`/tickets?customer=${encodeURIComponent(customer)}&status=closed`);
    await expect(page.getByRole('row', { name: new RegExp(number) })).toBeVisible();
    await page.getByRole('link', { name: 'Summary' }).click();
    await expect(page.getByRole('table', { name: 'Status' })).toBeVisible();
    await expect(page.getByRole('row', { name: /^Closed [1-9]/ })).toBeVisible();
  });
});

test('every sort and filter the screen offers is one the API accepts', async ({ page }) => {
  await page.goto('/tickets');
  await logIn(page, ADMIN);
  for (const column of ['Ticket', 'Customer', 'Status', 'Priority', 'Hours', 'Updated']) {
    await page.getByRole('button', { name: column, exact: true }).click();
    await expect(page.getByText(/^1 to \d+ of/)).toBeVisible();
    await expect(page.getByRole('columnheader', { name: column })).toHaveAttribute('aria-sort');
  }
  for (const label of ['Status', 'Priority']) {
    const options = await page.getByLabel(label, { exact: true }).locator('option').all();
    for (const option of options.slice(1)) {
      const answer = page.waitForResponse((response) => /\/tickets\?/.test(response.url()));
      await page
        .getByLabel(label, { exact: true })
        .selectOption((await option.getAttribute('value')) ?? '');
      expect((await answer).status()).toBe(200);
    }
  }
});

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill(ADMIN.username);
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('The username or password is wrong.');
});

test('an agent changes their password and the old one stops working', async ({ page }) => {
  const next = `${password}-2`;
  await page.goto('/password');
  await logIn(page, otherAgent);
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password', { exact: true }).fill(next);
  await page.getByLabel('New password again').fill(next);
  await press(page, 'Change password');
  await expect(page.getByText('Log in with the new one')).toBeVisible();
  await page.getByLabel('Username').fill(otherAgent.username);
  await page.getByLabel('Password').fill(password);
  await press(page, 'Log in');
  await expect(page.getByRole('alert')).toHaveText('The username or password is wrong.');
  await logIn(page, { username: otherAgent.username, password: next });
});

test('a reset request and a made-up code get safe answers', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel('Email address').fill(`nobody-${run}@example.com`);
  await press(page, 'Send code');
  await page.getByRole('link', { name: 'Enter the code' }).click();
  await page.getByLabel('Code from the email').fill('made-up');
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('New password again').fill(password);
  await press(page, 'Change password');
  await expect(page.getByText('wrong, used or expired')).toBeVisible();
});

test('an admin creates, promotes and deactivates a user', async ({ page }) => {
  const username = `new-${run}`;
  await page.goto('/users/new');
  await logIn(page, ADMIN);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email address').fill(`${username}@example.com`);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('New password again').fill(password);
  await press(page, 'Create user');
  await expect(page.getByText('User created.')).toBeVisible();

  await page.getByLabel('Role').selectOption('Admin');
  await press(page, 'Save details');
  await expect(page.getByText('Details saved.')).toBeVisible();

  await press(page, 'Deactivate');
  await press(page, `Deactivate ${username}`);
  await expect(page.getByText('User deactivated')).toBeVisible();
  await press(page, 'Log out');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await press(page, 'Log in');
  await expect(page.getByRole('alert')).toHaveText('The username or password is wrong.');
});

test('an admin imports a file and sees why a row was skipped', async ({ page }) => {
  const number = String(Math.floor(100_000_000 + Math.random() * 900_000_000));
  const rows = [
    'ticket_id,customer,priority,status,hours',
    `${number},Imported ${run},high,new,2.5`,
    `12,Imported ${run},high,new,2.5`,
  ];
  const file = { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) };
  await page.goto('/tickets/import');
  await logIn(page, ADMIN);
  await page.getByLabel('CSV file').setInputFiles(file);
  await press(page, 'Import');
  await expect(page.getByText('Of 2 rows, 1 added, 0 updated and 1 skipped.')).toBeVisible();
  await expect(page.getByRole('row', { name: /^3 12 .*9 digits/ })).toBeVisible();

  await page.getByLabel('CSV file').setInputFiles({ ...file, buffer: Buffer.from('a,b\n1,2') });
  await press(page, 'Import');
  await expect(page.getByRole('alert')).toContainText('Nothing was imported.');
});

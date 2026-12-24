import type { Page } from '@playwright/test';

import type { Role, Ticket } from '../src/api/types';

// A small stand-in for ticket_service, so these checks need no database. The tests in e2e/live
// run against the real service.
const base = {
  priority: 'high',
  hours: '2.5',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-02T11:30:00Z',
} as const;

const statuses = [
  'new',
  'open',
  'in_progress',
  'awaiting_customer',
  'on_hold',
  'resolved',
  'closed',
] as const;

export const tickets: Ticket[] = statuses.map((status, index) => ({
  ...base,
  id: index + 1,
  ticket_id: String(100000001 + index),
  customer: index % 2 ? 'Northwind Traders' : 'Acme',
  status,
  assigned_agent_id: status === 'new' ? null : 7,
}));

const agent = { id: 7, username: 'sam', is_active: true };
const account = {
  ...agent,
  email: 'sam@example.com',
  role: 'agent',
  created_at: base.created_at,
  updated_at: base.updated_at,
};

export async function useFakeApi(page: Page): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const path = pathname.replace('/api', '');
    const one = /^\/tickets\/(\d+)$/.exec(path);
    if (path === '/tickets') {
      await route.fulfill({
        json: { items: tickets, total: tickets.length, page: 1, page_size: 30 },
      });
    } else if (path === '/tickets/summary') {
      await route.fulfill({
        json: {
          by_status: { new: 1, open: 3, closed: 12 },
          by_priority: { low: 4, high: 12 },
          by_customer: { Acme: 9, 'Northwind Traders': 7 },
        },
      });
    } else if (path === '/agents') await route.fulfill({ json: [agent] });
    else if (path === '/users')
      await route.fulfill({ json: [account, { ...account, id: 8, username: 'priya' }] });
    else if (one) await route.fulfill({ json: tickets[Number(one[1]) - 1] });
    else await route.fulfill({ status: 404, json: { detail: 'Not Found' } });
  });
}

export async function logInAs(page: Page, role: Role): Promise<void> {
  await page.addInitScript(
    ([who]) => {
      const session = {
        token: 'fake',
        username: 'sam',
        userId: 7,
        role: who,
        expiresAt: Date.now() + 3_600_000,
      };
      sessionStorage.setItem('support-portal.session', JSON.stringify(session));
    },
    [role],
  );
}

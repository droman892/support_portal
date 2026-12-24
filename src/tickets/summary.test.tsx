import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';

import type { TicketSummary } from '../api/types';
import { emptySummary } from '../test/fixtures';
import { logInAs, renderApp } from '../test/render-app';
import { server } from '../test/server';

function serve(summary: Partial<TicketSummary>) {
  server.use(
    http.get('*/api/tickets/summary', () => HttpResponse.json({ ...emptySummary, ...summary })),
  );
  logInAs();
  return renderApp('/summary');
}

it('shows every status, and links each count to its tickets', async () => {
  serve({
    by_status: { open: 3, on_hold: 1 },
    by_priority: { high: 4 },
    by_customer: { 'Pine & Oak': 1, Acme: 3 },
  });
  expect(await screen.findByText(/^4 tickets in all/)).toBeInTheDocument();

  const status = screen.getByRole('table', { name: 'Status' });
  expect(within(status).getByRole('row', { name: 'On hold 1' })).toBeInTheDocument();
  expect(within(status).getByRole('link', { name: 'On hold' })).toHaveAttribute(
    'href',
    '/tickets?status=on_hold',
  );
  // Nothing to look at, so nothing to choose.
  expect(within(status).getByRole('row', { name: 'New 0' })).toBeInTheDocument();
  expect(within(status).queryByRole('link', { name: 'New' })).not.toBeInTheDocument();

  const customers = within(screen.getByRole('table', { name: 'Customer' })).getAllByRole('link');
  expect(customers.map((link) => link.textContent)).toEqual(['Acme', 'Pine & Oak']);
  expect(customers[1]).toHaveAttribute('href', '/tickets?customer=Pine+%26+Oak');
});

it('shows the ten largest customers first and the rest on request', async () => {
  const names = Array.from({ length: 12 }, (_, index) => [`Customer ${index + 1}`, 12 - index]);
  const { user } = serve({ by_status: { new: 78 }, by_customer: Object.fromEntries(names) });
  const table = await screen.findByRole('table', { name: 'Customer' });
  expect(within(table).getAllByRole('link')).toHaveLength(10);
  await user.click(screen.getByRole('button', { name: 'Show all 12' }));
  expect(within(table).getAllByRole('link')).toHaveLength(12);
});

it('invites the first ticket when there are none', async () => {
  serve({});
  expect(await screen.findByRole('link', { name: 'Create a ticket' })).toBeInTheDocument();
});

it('explains a failure', async () => {
  server.use(
    http.get('*/api/tickets/summary', () =>
      HttpResponse.json({ detail: 'Not today' }, { status: 403 }),
    ),
  );
  logInAs();
  renderApp('/summary');
  expect(await screen.findByRole('alert')).toHaveTextContent('Not today');
});

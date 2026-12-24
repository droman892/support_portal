import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { emptySummary, makePage, makeTicket } from '../test/fixtures';
import { logInAs, renderApp } from '../test/render-app';
import { server } from '../test/server';

let queries: URLSearchParams[] = [];
let page = makePage([makeTicket()]);

beforeEach(() => {
  queries = [];
  page = makePage([makeTicket()]);
  server.use(
    http.get('*/api/tickets', ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json(page);
    }),
    http.get('*/api/tickets/summary', () =>
      HttpResponse.json({ ...emptySummary, by_customer: { Acme: 2, Zephyr: 1 } }),
    ),
    http.get('*/api/agents', () =>
      HttpResponse.json([{ id: 8, username: 'priya', is_active: true }]),
    ),
  );
});

const lastQuery = () => Object.fromEntries(queries.at(-1) ?? []);

describe('the ticket list', () => {
  it('shows each ticket with names in place of id numbers', async () => {
    page = makePage([
      makeTicket(),
      makeTicket({ id: 2, ticket_id: '100000002', assigned_agent_id: 8, status: 'on_hold' }),
      makeTicket({ id: 3, ticket_id: '100000003', assigned_agent_id: null, status: 'new' }),
    ]);
    logInAs({ id: 7, username: 'sam' });
    renderApp('/');

    const mine = await screen.findByRole('row', { name: /100000001/ });
    expect(within(mine).getByText('sam (you)')).toBeInTheDocument();
    expect(within(mine).getByRole('link')).toHaveAttribute('href', '/tickets/1');
    const other = screen.getByRole('row', { name: /100000002/ });
    expect(await within(other).findByText('priya')).toBeInTheDocument();
    expect(within(other).getByText('On hold')).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /100000003/ })).getByText('Unassigned'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 to 3 of 3 tickets')).toBeInTheDocument();
  });

  it('falls back to a number when this ticket_service does not share names', async () => {
    server.use(
      http.get('*/api/agents', () => HttpResponse.json({ detail: 'Not Found' }, { status: 404 })),
    );
    page = makePage([makeTicket({ assigned_agent_id: 8 })]);
    logInAs();
    renderApp('/tickets');
    expect(await screen.findByRole('cell', { name: 'Agent 8' })).toBeInTheDocument();
  });

  it('puts a filter in the address, asks the API for it and returns to page 1', async () => {
    logInAs();
    const { user, address } = renderApp('/tickets?page=3');
    await user.selectOptions(await screen.findByLabelText('Status'), 'On hold');
    expect(address()).toBe('/tickets?status=on_hold');
    await screen.findByText('1 to 1 of 1 ticket');
    expect(lastQuery()).toMatchObject({ status: 'on_hold', page: '1' });
  });

  it('reads the filters of a shared address and can clear them', async () => {
    logInAs();
    const { user, address } = renderApp('/tickets?priority=high&customer=Acme&agent=8');
    expect(await screen.findByLabelText('Priority')).toHaveValue('high');
    expect(screen.getByLabelText('Customer (full name)')).toHaveValue('Acme');
    expect(screen.getByLabelText('Assigned to')).toHaveValue('8');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(address()).toBe('/tickets');
    expect(screen.getByLabelText('Customer (full name)')).toHaveValue('');
  });

  it('refuses a short ticket number before asking the API', async () => {
    logInAs();
    const { user, address } = renderApp('/tickets');
    const box = await screen.findByLabelText('Ticket number');
    await user.type(box, '1234{Enter}');
    expect(box).toHaveAccessibleDescription('Enter all 9 digits');
    expect(address()).toBe('/tickets');
    await user.type(box, '56789{Enter}');
    expect(address()).toBe('/tickets?number=123456789');
  });

  it('sorts by a column and says so to a screen reader', async () => {
    logInAs();
    const { user } = renderApp('/tickets');
    await user.click(await screen.findByRole('button', { name: 'Priority' }));
    expect(screen.getByRole('columnheader', { name: 'Priority' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    expect(lastQuery()).toMatchObject({ sort: 'priority', order: 'desc' });
  });

  it('moves between pages', async () => {
    page = makePage([makeTicket()], { total: 31 });
    logInAs();
    const { user, address } = renderApp('/tickets');
    expect(await screen.findByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(address()).toBe('/tickets?page=2');
    expect(await screen.findByText('31 to 31 of 31 tickets')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('offers a way back from a page past the end', async () => {
    page = makePage([], { total: 31 });
    logInAs();
    const { user, address } = renderApp('/tickets?page=9');
    expect(await screen.findByText('This page is past the last of 31 tickets.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(address()).toBe('/tickets?page=2');
  });

  it('tells no tickets apart from no matches', async () => {
    page = makePage([]);
    logInAs();
    const { user } = renderApp('/tickets');
    expect(await screen.findByText('There are no tickets yet.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Priority'), 'Low');
    expect(await screen.findByText(/No tickets match these filters/)).toBeInTheDocument();
  });

  it('explains a failure and tries again on request', async () => {
    server.use(
      http.get(
        '*/api/tickets',
        () => HttpResponse.json({ detail: 'You may not see this' }, { status: 403 }),
        { once: true },
      ),
    );
    logInAs();
    const { user } = renderApp('/tickets');
    expect(await screen.findByRole('alert')).toHaveTextContent('You may not see this');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('row', { name: /100000001/ })).toBeInTheDocument();
  });

  it('logs out when the API stops accepting the token', async () => {
    server.use(
      http.get('*/api/tickets', () => HttpResponse.json({ detail: 'no' }, { status: 401 })),
    );
    logInAs();
    renderApp('/tickets?status=open');
    expect(await screen.findByText(/Your session ended/)).toBeInTheDocument();
  });
});

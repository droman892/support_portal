import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Ticket } from '../api/types';
import { emptySummary, makePage, makeTicket } from '../test/fixtures';
import { logInAs, renderApp } from '../test/render-app';
import { server } from '../test/server';

let ticket: Ticket;
let sent: unknown[] = [];

beforeEach(() => {
  ticket = makeTicket();
  sent = [];
  const change = (part: Partial<Ticket>) => {
    ticket = { ...ticket, ...part };
    return HttpResponse.json(ticket);
  };
  server.use(
    http.get('*/api/tickets/1', () => HttpResponse.json(ticket)),
    http.patch('*/api/tickets/1', async ({ request }) => {
      const body = (await request.json()) as Partial<Ticket>;
      sent.push(body);
      return change(body);
    }),
    http.post('*/api/tickets/1/resolution', async ({ request }) => {
      const body = (await request.json()) as { decision: string };
      sent.push(body);
      return change({ status: body.decision === 'accepted' ? 'closed' : 'in_progress' });
    }),
    http.get('*/api/tickets', () => HttpResponse.json(makePage([ticket]))),
    http.get('*/api/tickets/summary', () => HttpResponse.json(emptySummary)),
    http.get('*/api/agents', () => HttpResponse.json([])),
    http.get('*/api/users', () =>
      HttpResponse.json([
        { id: 1, username: 'root', role: 'admin', is_active: true },
        { id: 7, username: 'sam', role: 'agent', is_active: true },
        { id: 8, username: 'priya', role: 'agent', is_active: true },
        { id: 9, username: 'gone', role: 'agent', is_active: false },
      ]),
    ),
  );
});

const button = (name: string) => screen.getByRole('button', { name });
const refusePatch = (status: number, body: object) =>
  server.use(
    http.patch('*/api/tickets/1', () => HttpResponse.json(body, { status }), { once: true }),
  );

describe('the ticket page', () => {
  it('shows the ticket and its place in the lifecycle', async () => {
    ticket = makeTicket({ status: 'on_hold' });
    logInAs();
    renderApp('/tickets/1');
    expect(await screen.findByRole('heading', { name: 'Ticket 100000001' })).toBeInTheDocument();
    const progress = screen.getByRole('region', { name: 'Progress' });
    expect(within(progress).getByText('On hold')).toHaveAttribute('aria-current', 'step');
    expect(progress).toHaveTextContent('Waiting on an outside team or vendor');
    expect(screen.getByText('sam (you)')).toBeInTheDocument();
  });

  it('moves a ticket on and says so', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await screen.findByText('Move this ticket to:');
    expect(screen.queryByRole('button', { name: 'Resolved' })).not.toBeInTheDocument();
    await user.click(button('In progress'));
    const result = await screen.findByText('Moved to In progress.');
    expect(result.parentElement).toHaveFocus();
    expect(sent).toEqual([{ status: 'in_progress' }]);
    expect(button('Resolved')).toBeInTheDocument();
  });

  it('offers nothing to an agent who is not assigned', async () => {
    logInAs({ id: 8 });
    renderApp('/tickets/1');
    expect(await screen.findByText(/Only the assigned agent or an admin/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Assignment' })).not.toBeInTheDocument();
  });

  it('offers nothing on a closed ticket, even to an admin', async () => {
    ticket = makeTicket({ status: 'closed' });
    logInAs({ id: 1, role: 'admin' });
    renderApp('/tickets/1');
    expect(await screen.findByText(/nothing on it can change/)).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((item) => item.textContent)).toEqual(['Log out']);
  });

  it('explains a clash and shows what the ticket became', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await screen.findByText('Move this ticket to:');
    refusePatch(409, {
      detail: 'Status cannot change from on_hold to in_progress',
      errors: [{ field: 'status', value: 'on_hold', existing_id: 1 }],
    });
    ticket = makeTicket({ status: 'on_hold' });
    await user.click(button('In progress'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Status cannot change');
    expect(await screen.findByText('Waiting on an outside team or vendor')).toBeInTheDocument();
  });

  it('says when a ticket does not exist', async () => {
    server.use(
      http.get('*/api/tickets/5', () =>
        HttpResponse.json({ detail: 'Ticket not found' }, { status: 404 }),
      ),
    );
    logInAs();
    renderApp('/tickets/5');
    expect(await screen.findByRole('heading', { name: 'Ticket not found' })).toBeInTheDocument();
  });

  it('does not ask the API about an address that cannot be a ticket', () => {
    logInAs();
    renderApp('/tickets/abc');
    expect(screen.getByRole('heading', { name: 'Ticket not found' })).toBeInTheDocument();
  });
});

describe('editing details', () => {
  it('sends only what changed', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'Edit details' }));
    await user.clear(screen.getByLabelText('Hours'));
    await user.type(screen.getByLabelText('Hours'), '2.5');
    await user.click(button('Save details'));
    expect(await screen.findByText('Details saved.')).toBeInTheDocument();
    expect(sent).toEqual([{ hours: '2.5' }]);
  });

  it('checks the values before sending them', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'Edit details' }));
    await user.clear(screen.getByLabelText('Customer'));
    await user.click(button('Save details'));
    expect(screen.getByLabelText('Customer')).toHaveAccessibleDescription('Enter the customer');
    expect(sent).toEqual([]);
  });

  it("puts the API's own message beside the field and keeps the text", async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'Edit details' }));
    await user.type(screen.getByLabelText('Customer'), ' Ltd');
    refusePatch(422, {
      detail: 'Request validation failed',
      errors: [{ field: 'customer', location: 'body', message: 'is not allowed' }],
    });
    await user.click(button('Save details'));
    await waitFor(() =>
      expect(screen.getByLabelText('Customer')).toHaveAccessibleDescription('is not allowed'),
    );
    expect(screen.getByLabelText('Customer')).toHaveValue('Acme Ltd');
  });

  it('sends nothing when nothing changed or the user cancels', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'Edit details' }));
    await user.click(button('Save details'));
    await user.click(button('Edit details'));
    await user.click(button('Cancel'));
    expect(button('Edit details')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });
});

describe('a resolved ticket', () => {
  beforeEach(() => {
    ticket = makeTicket({ status: 'resolved' });
  });

  it('warns that closing is permanent before it closes', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'Yes, it worked' }));
    expect(screen.getByText(/Closing is permanent/)).toBeInTheDocument();
    expect(sent).toEqual([]);
    await user.click(button('Close the ticket'));
    expect(await screen.findByText('Ticket closed.')).toBeInTheDocument();
    expect(sent).toEqual([{ decision: 'accepted', note: null }]);
  });

  it('needs a note to go back to work', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'No, still a problem' }));
    await user.click(button('Send back to work'));
    const note = screen.getByLabelText('What still fails?');
    expect(note).toHaveAccessibleDescription('Say what still fails');
    expect(sent).toEqual([]);
    await user.type(note, 'Still offline');
    await user.click(button('Send back to work'));
    expect(await screen.findByText('Moved back to In progress.')).toBeInTheDocument();
    expect(sent).toEqual([{ decision: 'rejected', note: 'Still offline' }]);
  });

  it('can be cancelled', async () => {
    logInAs();
    const { user } = renderApp('/tickets/1');
    await user.click(await screen.findByRole('button', { name: 'Yes, it worked' }));
    await user.click(button('Cancel'));
    expect(button('Yes, it worked')).toBeInTheDocument();
  });
});

describe('assigning a ticket', () => {
  it('lets an admin choose an active agent', async () => {
    ticket = makeTicket({ status: 'new', assigned_agent_id: null });
    logInAs({ id: 1, role: 'admin', username: 'root' });
    const { user } = renderApp('/tickets/1');
    expect(await screen.findByText(/Assign this ticket to an agent/)).toBeInTheDocument();
    const box = screen.getByLabelText('Agent');
    await screen.findByRole('option', { name: 'priya' });
    expect(
      within(box)
        .getAllByRole('option')
        .map((item) => item.textContent),
    ).toEqual(['Unassigned', 'sam', 'priya']);
    await user.selectOptions(box, 'priya');
    await user.click(button('Save assignment'));
    expect(await screen.findByText('Assigned to priya.')).toBeInTheDocument();
    expect(sent).toEqual([{ assigned_agent_id: 8 }]);
    expect(button('Open')).toBeInTheDocument();
  });

  it('does not offer to unassign a ticket that has been opened', async () => {
    logInAs({ id: 1, role: 'admin' });
    renderApp('/tickets/1');
    await screen.findByRole('option', { name: 'priya' });
    expect(screen.queryByRole('option', { name: 'Unassigned' })).not.toBeInTheDocument();
    expect(button('Save assignment')).toBeDisabled();
  });
});

describe('creating a ticket', () => {
  async function fillIn(user: ReturnType<typeof renderApp>['user']) {
    await user.type(await screen.findByLabelText('Ticket number'), '100000001');
    await user.type(screen.getByLabelText('Customer'), 'Acme');
    await user.type(screen.getByLabelText('Hours'), '1.5');
    await user.selectOptions(screen.getByLabelText('Assign to'), 'sam (you)');
    await user.click(button('Create ticket'));
  }

  it('creates it and opens its page', async () => {
    server.use(
      http.post('*/api/tickets', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(ticket, { status: 201 });
      }),
    );
    logInAs();
    const { user, address } = renderApp('/tickets/new');
    await fillIn(user);
    expect(await screen.findByText('Ticket created.')).toBeInTheDocument();
    expect(address()).toBe('/tickets/1');
    expect(sent).toEqual([
      {
        ticket_id: '100000001',
        customer: 'Acme',
        priority: 'medium',
        hours: '1.5',
        assigned_agent_id: 7,
      },
    ]);
  });

  it('links to the ticket that already has the number', async () => {
    server.use(
      http.post('*/api/tickets', () =>
        HttpResponse.json(
          { detail: 'ticket_id already exists', errors: [{ field: 'ticket_id', existing_id: 1 }] },
          { status: 409 },
        ),
      ),
    );
    logInAs();
    const { user } = renderApp('/tickets/new');
    await fillIn(user);
    expect(await screen.findByRole('link', { name: 'Open it' })).toHaveAttribute(
      'href',
      '/tickets/1',
    );
  });

  it('lets an agent take the ticket but not hand it to a colleague', async () => {
    server.use(
      http.get('*/api/agents', () =>
        HttpResponse.json([{ id: 8, username: 'priya', is_active: true }]),
      ),
    );
    logInAs();
    renderApp('/tickets/new');
    const box = await screen.findByLabelText('Assign to');
    expect(
      within(box)
        .getAllByRole('option')
        .map((item) => item.textContent),
    ).toEqual(['Unassigned', 'sam (you)']);
  });

  it('names every missing field at once', async () => {
    logInAs();
    const { user } = renderApp('/tickets/new');
    await user.click(await screen.findByRole('button', { name: 'Create ticket' }));
    expect(screen.getByLabelText('Ticket number')).toBeInvalid();
    expect(screen.getByLabelText('Customer')).toBeInvalid();
    expect(screen.getByLabelText('Hours')).toBeInvalid();
  });
});

import { describe, expect, it } from 'vitest';

import { STATUSES } from '../api/types';
import type { Session } from '../auth/session';
import { makeTicket } from '../test/fixtures';
import { checkDraft, nextStatuses, whyReadOnly } from './rules';

const user = (role: Session['role'], userId = 7): Session => ({
  token: 't',
  username: 'sam',
  userId,
  role,
  expiresAt: 0,
});

describe('nextStatuses', () => {
  // The same table as ticket_service's services/ticket_lifecycle.py.
  it.each([
    ['new', ['open']],
    ['open', ['in_progress', 'awaiting_customer', 'on_hold']],
    ['in_progress', ['awaiting_customer', 'on_hold', 'resolved']],
    ['awaiting_customer', ['in_progress', 'on_hold', 'resolved']],
    ['on_hold', ['in_progress', 'awaiting_customer', 'resolved']],
    ['resolved', []],
    ['closed', []],
  ] as const)('from %s offers %j', (status, expected) => {
    expect(nextStatuses(makeTicket({ status }))).toEqual(expected);
  });

  it('does not offer to open a ticket nobody is assigned to', () => {
    expect(nextStatuses(makeTicket({ status: 'new', assigned_agent_id: null }))).toEqual([]);
  });
});

describe('whyReadOnly', () => {
  it('lets the assigned agent and any admin change every ticket that is not closed', () => {
    for (const status of STATUSES.filter((item) => item !== 'closed')) {
      expect(whyReadOnly(makeTicket({ status }), user('agent', 7))).toBeNull();
      expect(whyReadOnly(makeTicket({ status }), user('admin', 1))).toBeNull();
    }
  });

  it('explains why everyone else cannot', () => {
    expect(whyReadOnly(makeTicket(), user('agent', 8))).toMatch(/assigned agent or an admin/);
    expect(whyReadOnly(makeTicket({ assigned_agent_id: null }), user('agent'))).toMatch(
      /until it is assigned/,
    );
    expect(whyReadOnly(makeTicket({ status: 'closed' }), user('admin'))).toMatch(/closed/);
  });
});

describe('checkDraft', () => {
  const draft = { ticketNumber: '123456789', customer: 'Acme', hours: '1.5' };

  it.each(['0.5', '40', '40.0', '2.50', ' 3 '])('accepts %s hours', (hours) => {
    expect(checkDraft({ ...draft, hours })).toEqual({});
  });

  it.each(['', '0', '40.5', '1.25', '1e1', '-1', 'two', '1,5'])('refuses "%s" hours', (hours) => {
    expect(checkDraft({ ...draft, hours })).toHaveProperty('hours');
  });

  it('checks the ticket number and customer', () => {
    expect(checkDraft({ ...draft, ticketNumber: '12345678', customer: '  ' })).toEqual({
      ticketNumber: 'Enter exactly 9 digits',
      customer: 'Enter the customer',
    });
    expect(checkDraft({ ...draft, customer: 'x'.repeat(31) })).toHaveProperty('customer');
  });
});

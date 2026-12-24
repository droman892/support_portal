import type { Status, Ticket } from '../api/types';
import type { Session } from '../auth/session';

// ticket_service enforces all of these rules. They are repeated here only so the screens never
// offer something it would refuse.
const WORKING: readonly Status[] = ['in_progress', 'awaiting_customer', 'on_hold'];

/** The statuses an ordinary update may move a ticket to. Resolved needs a decision instead. */
export function nextStatuses(ticket: Ticket): Status[] {
  switch (ticket.status) {
    case 'new':
      return ticket.assigned_agent_id === null ? [] : ['open'];
    case 'open':
      return [...WORKING];
    case 'in_progress':
    case 'awaiting_customer':
    case 'on_hold':
      return [...WORKING.filter((status) => status !== ticket.status), 'resolved'];
    case 'resolved':
    case 'closed':
      return [];
  }
}

/** Why this user cannot change the ticket, or null when they can. */
export function whyReadOnly(ticket: Ticket, user: Session): string | null {
  if (ticket.status === 'closed') return 'This ticket is closed, so nothing on it can change.';
  if (user.role === 'admin' || ticket.assigned_agent_id === user.userId) return null;
  return ticket.assigned_agent_id === null
    ? 'Only an admin can change this ticket until it is assigned.'
    : 'Only the assigned agent or an admin can change this ticket.';
}

export interface TicketDraft {
  ticketNumber: string;
  customer: string;
  hours: string;
}
export type DraftProblems = Partial<Record<keyof TicketDraft, string>>;

export function checkDraft({ ticketNumber, customer, hours }: TicketDraft): DraftProblems {
  const problems: DraftProblems = {};
  if (!/^[0-9]{9}$/.test(ticketNumber)) problems.ticketNumber = 'Enter exactly 9 digits';
  if (!customer.trim()) problems.customer = 'Enter the customer';
  else if (customer.trim().length > 30) problems.customer = 'Use 30 characters or fewer';
  const value = /^[0-9]{1,2}(\.[0-9]+)?$/.test(hours.trim()) ? Number(hours) : Number.NaN;
  if (!(value >= 0.5 && value <= 40) || !Number.isInteger(value * 2)) {
    problems.hours = 'Enter 0.5 to 40, in steps of 0.5';
  }
  return problems;
}

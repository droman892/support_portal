import type { Ticket, TicketPage, TicketSummary } from '../api/types';

export function makeTicket(part: Partial<Ticket> = {}): Ticket {
  return {
    id: 1,
    ticket_id: '100000001',
    customer: 'Acme',
    priority: 'medium',
    status: 'open',
    hours: '1.5',
    assigned_agent_id: 7,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-02T11:30:00Z',
    ...part,
  };
}

export function makePage(items: Ticket[], part: Partial<TicketPage> = {}): TicketPage {
  return { items, total: items.length, page: 1, page_size: 30, ...part };
}

export const emptySummary: TicketSummary = { by_status: {}, by_priority: {}, by_customer: {} };

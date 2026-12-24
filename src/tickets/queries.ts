import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import type { Priority, Ticket, TicketPage, TicketSummary } from '../api/types';
import { useAuth } from '../auth/auth-context';
import { toQuery, type TicketFilters } from './filters';

// Everything about tickets starts with this key, so one call refreshes all of it after a change.
export const TICKETS_KEY = ['tickets'] as const;

export function useTicketPage(filters: TicketFilters) {
  const { api } = useAuth();
  return useQuery({
    queryKey: [...TICKETS_KEY, 'list', filters],
    queryFn: ({ signal }) => api<TicketPage>('/tickets', { query: toQuery(filters), signal }),
    // The old rows stay on screen while the next page or filter loads.
    placeholderData: keepPreviousData,
  });
}

export function useTicketSummary() {
  const { api } = useAuth();
  return useQuery({
    queryKey: [...TICKETS_KEY, 'summary'],
    queryFn: ({ signal }) => api<TicketSummary>('/tickets/summary', { signal }),
  });
}

export function useTicket(id: number) {
  const { api } = useAuth();
  return useQuery({
    queryKey: [...TICKETS_KEY, 'one', id],
    queryFn: ({ signal }) => api<Ticket>(`/tickets/${id}`, { signal }),
  });
}

export type TicketChange = Partial<
  Pick<Ticket, 'customer' | 'priority' | 'status' | 'assigned_agent_id'> & { hours: string }
>;
export interface NewTicket {
  ticket_id: string;
  customer: string;
  priority: Priority;
  hours: string;
  assigned_agent_id: number | null;
}
export interface Decision {
  decision: 'accepted' | 'rejected';
  note: string | null;
}

/** Every change answers with the whole ticket, which replaces the copy on screen. */
function useTicketMutation<Input>(send: (api: ApiClient, input: Input) => Promise<Ticket>) {
  const { api } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => send(api, input),
    onSuccess: (ticket) => client.setQueryData([...TICKETS_KEY, 'one', ticket.id], ticket),
    // After a refusal too, because the usual cause is that someone else changed the ticket first.
    onSettled: () => client.invalidateQueries({ queryKey: TICKETS_KEY }),
  });
}

export const useCreateTicket = () =>
  useTicketMutation((api, body: NewTicket) => api<Ticket>('/tickets', { method: 'POST', body }));

export const useUpdateTicket = (id: number) =>
  useTicketMutation((api, body: TicketChange) =>
    api<Ticket>(`/tickets/${id}`, { method: 'PATCH', body }),
  );

export const useDecideTicket = (id: number) =>
  useTicketMutation((api, body: Decision) =>
    api<Ticket>(`/tickets/${id}/resolution`, { method: 'POST', body }),
  );

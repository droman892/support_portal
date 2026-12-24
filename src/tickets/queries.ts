import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type { TicketPage, TicketSummary } from '../api/types';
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

import { PRIORITIES, STATUSES, type Priority, type Status } from '../api/types';

export const SORT_FIELDS = [
  'ticket_id',
  'customer',
  'priority',
  'status',
  'hours',
  'assigned_agent_id',
  'created_at',
  'updated_at',
] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export interface TicketFilters {
  ticketNumber: string;
  customer: string;
  status: Status | undefined;
  priority: Priority | undefined;
  agentId: number | undefined;
  sort: SortField;
  order: 'asc' | 'desc';
  page: number;
}

export const PAGE_SIZE = 30;
export const MAX_CUSTOMER_LENGTH = 30;

const DEFAULTS: TicketFilters = {
  ticketNumber: '',
  customer: '',
  status: undefined,
  priority: undefined,
  agentId: undefined,
  sort: 'updated_at',
  order: 'desc',
  page: 1,
};

/**
 * Filters live in the address, so a view can be bookmarked and shared. Anyone can edit an address,
 * so a value the API would refuse is ignored instead of breaking the page.
 */
export function readFilters(params: URLSearchParams): TicketFilters {
  const number = params.get('number') ?? '';
  return {
    ticketNumber: /^[0-9]{9}$/.test(number) ? number : '',
    customer: (params.get('customer') ?? '').trim().slice(0, MAX_CUSTOMER_LENGTH),
    status: oneOf(STATUSES, params.get('status')),
    priority: oneOf(PRIORITIES, params.get('priority')),
    agentId: positiveInteger(params.get('agent')),
    sort: oneOf(SORT_FIELDS, params.get('sort')) ?? DEFAULTS.sort,
    order: oneOf(['asc', 'desc'] as const, params.get('order')) ?? DEFAULTS.order,
    page: positiveInteger(params.get('page')) ?? DEFAULTS.page,
  };
}

/** Writes only what differs from the defaults, which keeps shared addresses short. */
export function writeFilters(filters: TicketFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.ticketNumber) params.set('number', filters.ticketNumber);
  if (filters.customer) params.set('customer', filters.customer);
  if (filters.status) params.set('status', filters.status);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.agentId) params.set('agent', String(filters.agentId));
  if (filters.sort !== DEFAULTS.sort || filters.order !== DEFAULTS.order) {
    params.set('sort', filters.sort);
    params.set('order', filters.order);
  }
  if (filters.page > 1) params.set('page', String(filters.page));
  return params;
}

export function toQuery(filters: TicketFilters) {
  return {
    ticket_id: filters.ticketNumber,
    customer: filters.customer,
    status: filters.status,
    priority: filters.priority,
    assigned_agent_id: filters.agentId,
    sort: filters.sort,
    order: filters.order,
    page: filters.page,
    page_size: PAGE_SIZE,
  };
}

export function hasFilters(filters: TicketFilters): boolean {
  return Boolean(
    filters.ticketNumber ||
    filters.customer ||
    filters.status ||
    filters.priority ||
    filters.agentId,
  );
}

/** Sorting by the current column turns it around. A new column starts with the useful end first. */
export function sortBy(filters: TicketFilters, field: SortField): TicketFilters {
  const textField = field === 'customer' || field === 'ticket_id' || field === 'status';
  const first = textField ? 'asc' : 'desc';
  const order = filters.sort !== field ? first : filters.order === 'asc' ? 'desc' : 'asc';
  return { ...filters, sort: field, order, page: 1 };
}

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | undefined {
  return allowed.find((item) => item === value);
}

const MAX_INTEGER = 2 ** 31 - 1;

function positiveInteger(value: string | null): number | undefined {
  if (!value || !/^[0-9]+$/.test(value)) return undefined;
  const number = Number(value);
  return number >= 1 && number <= MAX_INTEGER ? number : undefined;
}

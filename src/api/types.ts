// The shapes ticket_service sends and accepts. Kept in step by the browser tests that run
// against the real service (e2e/live).
export type Role = 'agent' | 'admin';

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** In lifecycle order. */
export const STATUSES = [
  'new',
  'open',
  'in_progress',
  'awaiting_customer',
  'on_hold',
  'resolved',
  'closed',
] as const;
export type Status = (typeof STATUSES)[number];

export interface Ticket {
  /** The database id, used in addresses. */
  id: number;
  /** The nine-digit number people use. */
  ticket_id: string;
  customer: string;
  priority: Priority;
  status: Status;
  /** Sent as text, for example "1.5", so no digits are lost. */
  hours: string;
  assigned_agent_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface TicketPage {
  items: Ticket[];
  total: number;
  page: number;
  page_size: number;
}

export interface TicketSummary {
  by_status: Partial<Record<Status, number>>;
  by_priority: Partial<Record<Priority, number>>;
  by_customer: Record<string, number>;
}

export interface ImportResult {
  total: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: { row_number: number; ticket_id: string; reason: string }[];
}

export interface User {
  id: number;
  username: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Agent {
  id: number;
  username: string;
  is_active: boolean;
}

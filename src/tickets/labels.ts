import { PRIORITIES, type Priority, type Status } from '../api/types';

export const STATUS_LABELS: Record<Status, string> = {
  new: 'New',
  open: 'Open',
  in_progress: 'In progress',
  awaiting_customer: 'Awaiting customer',
  on_hold: 'On hold',
  resolved: 'Resolved',
  closed: 'Closed',
};

/** Who has to act next. The status colors come from this, so they carry meaning. */
export const WAITING_ON: Record<Status, 'nobody' | 'us' | 'customer' | 'outside' | 'done'> = {
  new: 'nobody',
  open: 'us',
  in_progress: 'us',
  awaiting_customer: 'customer',
  on_hold: 'outside',
  resolved: 'customer',
  closed: 'done',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const priorityOptions = PRIORITIES.map((value) => ({
  value,
  label: PRIORITY_LABELS[value],
}));

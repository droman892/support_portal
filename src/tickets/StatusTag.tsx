import type { Status } from '../api/types';
import { STATUS_LABELS, WAITING_ON } from './labels';

export function StatusTag({ status }: { status: Status }) {
  return <span className={`status waiting-${WAITING_ON[status]}`}>{STATUS_LABELS[status]}</span>;
}

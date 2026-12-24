import type { Status } from '../api/types';
import { STATUS_LABELS, WAITING_ON } from './labels';

const STAGES: { label: string; statuses: Status[] }[] = [
  { label: 'New', statuses: ['new'] },
  { label: 'Open', statuses: ['open'] },
  { label: 'In work', statuses: ['in_progress', 'awaiting_customer', 'on_hold'] },
  { label: 'Resolved', statuses: ['resolved'] },
  { label: 'Closed', statuses: ['closed'] },
];

const WAITING_TEXT = {
  nobody: 'Nobody has taken this ticket yet',
  us: 'Waiting on the assigned agent',
  customer: 'Waiting on the customer',
  outside: 'Waiting on an outside team or vendor',
  done: 'Finished',
} as const;

/** Where the ticket is between arriving and closing, and who has to act next. */
export function LifecycleTrack({ status }: { status: Status }) {
  const current = STAGES.findIndex(({ statuses }) => statuses.includes(status));
  const waiting = WAITING_ON[status];
  return (
    <section className={`track waiting-${waiting}`} aria-label="Progress">
      <ol>
        {STAGES.map(({ label }, index) => (
          <li
            key={label}
            className={index < current ? 'passed' : index === current ? 'current' : undefined}
            aria-current={index === current ? 'step' : undefined}
          >
            {index === current ? STATUS_LABELS[status] : label}
          </li>
        ))}
      </ol>
      <p>{WAITING_TEXT[waiting]}</p>
    </section>
  );
}

import type { Ticket } from '../api/types';
import { useSession } from '../auth/auth-context';
import { reportChange, type Result } from '../ui/report-change';
import { changeProblem } from './change-problem';
import { STATUS_LABELS } from './labels';
import { useUpdateTicket } from './queries';
import { nextStatuses } from './rules';

interface Props {
  ticket: Ticket;
  onResult: (result: Result) => void;
}

export function StatusButtons({ ticket, onResult }: Props) {
  const { role } = useSession();
  const update = useUpdateTicket(ticket.id);
  const choices = nextStatuses(ticket);

  if (choices.length === 0) {
    return (
      <p>
        {role === 'admin'
          ? 'Assign this ticket to an agent before opening it.'
          : 'An admin has to assign this ticket before it can be opened.'}
      </p>
    );
  }
  return (
    <>
      <p>Move this ticket to:</p>
      <div className="button-row">
        {choices.map((status) => (
          <button
            key={status}
            className={status === 'resolved' ? 'button' : 'button button-quiet'}
            disabled={update.isPending}
            onClick={() =>
              void reportChange(
                update.mutateAsync({ status }),
                `Moved to ${STATUS_LABELS[status]}.`,
                changeProblem,
                onResult,
              )
            }
          >
            {STATUS_LABELS[status]}
          </button>
        ))}
      </div>
    </>
  );
}

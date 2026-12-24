import { useState, type FormEvent } from 'react';

import { ApiError } from '../api/client';
import type { Priority, Ticket } from '../api/types';
import { Notice } from '../ui/Notice';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';
import type { Result } from '../ui/report-change';
import { changeProblem } from './change-problem';
import { priorityOptions } from './labels';
import { useUpdateTicket, type TicketChange } from './queries';
import { checkDraft, type DraftProblems } from './rules';

interface Props {
  ticket: Ticket;
  /** Called with a result after saving, and with nothing after Cancel. */
  onDone: (result?: Result) => void;
}

export function EditForm({ ticket, onDone }: Props) {
  // The values when editing began. A refresh in the background must not count as the user's edit.
  const [original] = useState(ticket);
  const [customer, setCustomer] = useState(ticket.customer);
  const [priority, setPriority] = useState<Priority>(ticket.priority);
  const [hours, setHours] = useState(ticket.hours);
  const [problems, setProblems] = useState<DraftProblems>({});
  const update = useUpdateTicket(ticket.id);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = checkDraft({ ticketNumber: ticket.ticket_id, customer, hours });
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    // Only what changed is sent, so this cannot undo what someone else changed meanwhile.
    const change: TicketChange = {};
    if (customer.trim() !== original.customer) change.customer = customer.trim();
    if (priority !== original.priority) change.priority = priority;
    if (Number(hours) !== Number(original.hours)) change.hours = hours.trim();
    if (Object.keys(change).length === 0) {
      onDone();
      return;
    }
    update.mutate(change, {
      onSuccess: () => onDone({ tone: 'success', text: 'Details saved.' }),
      onError: (error) => {
        if (error instanceof ApiError && error.status === 422) setProblems(fromApi(error));
      },
    });
  }

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      {update.error && <Notice tone="error">{changeProblem(update.error)}</Notice>}
      <TextField
        autoFocus
        label="Customer"
        value={customer}
        error={problems.customer}
        onChange={(event) => setCustomer(event.target.value)}
      />
      <SelectField
        label="Priority"
        options={priorityOptions}
        value={priority}
        onChange={(event) => setPriority(event.target.value as Priority)}
      />
      <TextField
        label="Hours"
        hint="0.5 to 40, in steps of 0.5"
        inputMode="decimal"
        value={hours}
        error={problems.hours}
        onChange={(event) => setHours(event.target.value)}
      />
      <div className="button-row">
        <button className="button" disabled={update.isPending}>
          Save details
        </button>
        <button type="button" className="button button-quiet" onClick={() => onDone()}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const FIELD_NAMES: Record<string, keyof DraftProblems> = {
  ticket_id: 'ticketNumber',
  customer: 'customer',
  hours: 'hours',
};

/** Puts each message from the API beside the box it is about. */
export function fromApi(error: ApiError): DraftProblems {
  return Object.fromEntries(
    error.fields.flatMap(({ field, message }) => {
      const name = FIELD_NAMES[field];
      return name ? [[name, message]] : [];
    }),
  );
}

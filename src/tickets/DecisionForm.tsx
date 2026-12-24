import { useState, type FormEvent } from 'react';

import type { Ticket } from '../api/types';
import { TextAreaField } from '../ui/TextAreaField';
import { reportChange, type Result } from '../ui/report-change';
import { changeProblem } from './change-problem';
import { useDecideTicket } from './queries';

interface Props {
  ticket: Ticket;
  onResult: (result: Result) => void;
}

const MAX_NOTE_LENGTH = 2000;

/** Records whether the customer accepts the fix. Accepting closes the ticket, so it takes two steps. */
export function DecisionForm({ ticket, onResult }: Props) {
  const [choice, setChoice] = useState<'accepted' | 'rejected' | null>(null);
  const [note, setNote] = useState('');
  const [missingNote, setMissingNote] = useState(false);
  const decide = useDecideTicket(ticket.id);

  if (!choice) {
    return (
      <>
        <p>Did the fix work for the customer?</p>
        <div className="button-row">
          <button className="button button-quiet" onClick={() => setChoice('accepted')}>
            Yes, it worked
          </button>
          <button className="button button-quiet" onClick={() => setChoice('rejected')}>
            No, still a problem
          </button>
        </div>
      </>
    );
  }

  const accepting = choice === 'accepted';

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!choice) return;
    const text = note.trim();
    setMissingNote(!accepting && !text);
    if (!accepting && !text) return;
    void reportChange(
      decide.mutateAsync({ decision: choice, note: text || null }),
      accepting ? 'Ticket closed.' : 'Moved back to In progress.',
      changeProblem,
      onResult,
    );
  }

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <p>
        {accepting ? (
          <>
            <strong>Closing is permanent.</strong> Nobody can change or reopen a closed ticket, not
            even an admin.
          </>
        ) : (
          'The ticket goes back to In progress.'
        )}
      </p>
      <TextAreaField
        // The button that opened this form is gone, so the focus moves here.
        autoFocus
        label={accepting ? 'Note (optional)' : 'What still fails?'}
        value={note}
        maxLength={MAX_NOTE_LENGTH}
        error={missingNote && !note.trim() ? 'Say what still fails' : undefined}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="button-row">
        <button className="button" disabled={decide.isPending}>
          {accepting ? 'Close the ticket' : 'Send back to work'}
        </button>
        <button type="button" className="button button-quiet" onClick={() => setChoice(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

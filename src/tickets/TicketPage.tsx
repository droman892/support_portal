import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';

import { ApiError } from '../api/client';
import type { Ticket } from '../api/types';
import { useSession } from '../auth/auth-context';
import { useAgents } from '../staff/use-agents';
import { DateTime } from '../ui/DateTime';
import { LoadProblem } from '../ui/LoadProblem';
import { ResultNotice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { AssignForm } from './AssignForm';
import type { Result } from '../ui/report-change';
import { DecisionForm } from './DecisionForm';
import { EditForm } from './EditForm';
import { PRIORITY_LABELS } from './labels';
import { LifecycleTrack } from './LifecycleTrack';
import { useTicket } from './queries';
import { whyReadOnly } from './rules';
import { StatusButtons } from './StatusButtons';

export function TicketPage() {
  const { id = '' } = useParams();
  // The key starts a fresh page, with no leftover form text, when the ticket changes.
  return /^[1-9][0-9]{0,8}$/.test(id) ? (
    <LoadedTicket key={id} id={Number(id)} />
  ) : (
    <NoSuchTicket />
  );
}

function NoSuchTicket() {
  return (
    <>
      <PageHeading title="Ticket not found" />
      <p>
        No ticket is at this address. <Link to="/tickets">Go to the ticket list</Link>.
      </p>
    </>
  );
}

function LoadedTicket({ id }: { id: number }) {
  const { data: ticket, error, refetch } = useTicket(id);
  // The ticket stays on screen if only a refresh of it fails.
  if (ticket) return <TicketView ticket={ticket} />;
  if (error instanceof ApiError && error.status === 404) return <NoSuchTicket />;
  return (
    <>
      <PageHeading title="Ticket" />
      {error ? (
        <LoadProblem what="The ticket" error={error} onRetry={() => void refetch()} />
      ) : (
        <p role="status">Loading the ticket</p>
      )}
    </>
  );
}

function TicketView({ ticket }: { ticket: Ticket }) {
  const user = useSession();
  const { agentName } = useAgents();
  const created = (useLocation().state as { created?: boolean } | null)?.created;
  const [result, setResult] = useState<(Result & { key: number }) | null>(
    created ? { tone: 'success', text: 'Ticket created.', key: 0 } : null,
  );
  const [editing, setEditing] = useState(false);
  const report = (next: Result) => setResult((last) => ({ ...next, key: (last?.key ?? 0) + 1 }));

  const readOnly = whyReadOnly(ticket, user);

  return (
    <>
      <PageHeading title={`Ticket ${ticket.ticket_id}`} />
      {result && (
        <ResultNotice key={result.key} tone={result.tone}>
          {result.text}
        </ResultNotice>
      )}
      <LifecycleTrack status={ticket.status} />
      <div className="ticket-columns">
        <section className="panel" aria-labelledby="details-heading">
          <div className="panel-heading">
            <h2 id="details-heading">Details</h2>
            {!readOnly && !editing && (
              <button className="button button-quiet" onClick={() => setEditing(true)}>
                Edit details
              </button>
            )}
          </div>
          {editing && !readOnly ? (
            <EditForm
              ticket={ticket}
              onDone={(next) => {
                setEditing(false);
                if (next) report(next);
              }}
            />
          ) : (
            <dl className="details">
              <dt>Customer</dt>
              <dd>{ticket.customer}</dd>
              <dt>Priority</dt>
              <dd className={`priority-${ticket.priority}`}>{PRIORITY_LABELS[ticket.priority]}</dd>
              <dt>Hours</dt>
              <dd>{ticket.hours}</dd>
              <dt>Assigned to</dt>
              <dd>{agentName(ticket.assigned_agent_id)}</dd>
              <dt>Created</dt>
              <dd>
                <DateTime value={ticket.created_at} />
              </dd>
              <dt>Updated</dt>
              <dd>
                <DateTime value={ticket.updated_at} />
              </dd>
            </dl>
          )}
        </section>
        <div className="stack">
          <section className="panel stack" aria-labelledby="next-heading">
            <h2 id="next-heading">Next step</h2>
            {readOnly ? (
              <p>{readOnly}</p>
            ) : ticket.status === 'resolved' ? (
              <DecisionForm ticket={ticket} onResult={report} />
            ) : (
              <StatusButtons ticket={ticket} onResult={report} />
            )}
          </section>
          {!readOnly && user.role === 'admin' && (
            <AssignForm key={ticket.assigned_agent_id} ticket={ticket} onResult={report} />
          )}
        </div>
      </div>
    </>
  );
}

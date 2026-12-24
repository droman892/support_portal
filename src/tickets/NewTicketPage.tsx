import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import { ApiError } from '../api/client';
import type { Priority } from '../api/types';
import { useSession } from '../auth/auth-context';
import { useAgents } from '../staff/use-agents';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';
import { changeProblem } from './change-problem';
import { fromApi } from './EditForm';
import { priorityOptions } from './labels';
import { useCreateTicket } from './queries';
import { checkDraft, type DraftProblems } from './rules';

export function NewTicketPage() {
  const [ticketNumber, setTicketNumber] = useState('');
  const [customer, setCustomer] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [hours, setHours] = useState('');
  const [agentId, setAgentId] = useState('');
  const [problems, setProblems] = useState<DraftProblems>({});
  const create = useCreateTicket();
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = checkDraft({ ticketNumber: ticketNumber.trim(), customer, hours });
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    create.mutate(
      {
        ticket_id: ticketNumber.trim(),
        customer: customer.trim(),
        priority,
        hours: hours.trim(),
        assigned_agent_id: agentId ? Number(agentId) : null,
      },
      {
        onSuccess: ({ id }) => void navigate(`/tickets/${id}`, { state: { created: true } }),
        onError: (error) => {
          if (error instanceof ApiError && error.status === 422) setProblems(fromApi(error));
        },
      },
    );
  }

  return (
    <>
      <PageHeading title="Create ticket" />
      <form className="panel stack narrow" onSubmit={handleSubmit} noValidate>
        {create.error && <CreateProblem error={create.error} />}
        <TextField
          label="Ticket number"
          hint="9 digits"
          inputMode="numeric"
          autoComplete="off"
          value={ticketNumber}
          error={problems.ticketNumber}
          onChange={(event) => setTicketNumber(event.target.value)}
        />
        <TextField
          label="Customer"
          autoComplete="off"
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
          autoComplete="off"
          value={hours}
          error={problems.hours}
          onChange={(event) => setHours(event.target.value)}
        />
        <AgentChoice value={agentId} onChange={setAgentId} />
        <div className="button-row">
          <button className="button" disabled={create.isPending}>
            Create ticket
          </button>
          <Link to="/tickets" className="button button-quiet">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}

function CreateProblem({ error }: { error: Error }) {
  if (error instanceof ApiError && error.status === 409) {
    return (
      <Notice tone="error">
        A ticket with this number already exists.{' '}
        {error.existingId !== null && <Link to={`/tickets/${error.existingId}`}>Open it</Link>}
      </Notice>
    );
  }
  return <Notice tone="error">{changeProblem(error)}</Notice>;
}

function AgentChoice({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { role, userId } = useSession();
  const { agents, agentName } = useAgents();
  // An agent may take a new ticket, but only an admin may hand one to someone else.
  const ids =
    role === 'agent' ? [userId] : agents.filter((agent) => agent.is_active).map(({ id }) => id);
  return (
    <SelectField
      label="Assign to"
      options={[
        { value: '', label: 'Unassigned' },
        ...ids.map((id) => ({ value: String(id), label: agentName(id) })),
      ]}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

import { useState, type FormEvent } from 'react';

import type { Ticket } from '../api/types';
import { useAgents } from '../staff/use-agents';
import { SelectField } from '../ui/SelectField';
import { reportChange, type Result } from '../ui/report-change';
import { changeProblem } from './change-problem';
import { useUpdateTicket } from './queries';

interface Props {
  ticket: Ticket;
  onResult: (result: Result) => void;
}

export function AssignForm({ ticket, onResult }: Props) {
  const { agents, agentName } = useAgents();
  const update = useUpdateTicket(ticket.id);
  const current = ticket.assigned_agent_id;
  const [chosen, setChosen] = useState(String(current ?? ''));

  const options = agents
    .filter((agent) => agent.is_active || agent.id === current)
    .map(({ id, username, is_active: active }) => ({
      value: String(id),
      label: active ? username : `${username} (deactivated)`,
    }));
  if (current !== null && !agents.some((agent) => agent.id === current)) {
    options.push({ value: String(current), label: agentName(current) });
  }
  // Only a new ticket may have no agent.
  if (ticket.status === 'new') options.unshift({ value: '', label: 'Unassigned' });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const id = chosen ? Number(chosen) : null;
    void reportChange(
      update.mutateAsync({ assigned_agent_id: id }),
      id === null ? 'Ticket unassigned.' : `Assigned to ${agentName(id)}.`,
      changeProblem,
      onResult,
    );
  }

  return (
    <section className="panel" aria-labelledby="assign-heading">
      <form className="stack" onSubmit={handleSubmit}>
        <h2 id="assign-heading">Assignment</h2>
        <SelectField
          label="Agent"
          options={options}
          value={chosen}
          onChange={(event) => setChosen(event.target.value)}
        />
        <button
          className="button button-quiet"
          disabled={update.isPending || chosen === String(current ?? '')}
        >
          Save assignment
        </button>
      </form>
    </section>
  );
}

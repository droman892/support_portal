import { useId, useState, type FormEvent } from 'react';

import { PRIORITIES, STATUSES, type Priority, type Status } from '../api/types';
import { useSession } from '../auth/auth-context';
import { useAgents } from '../staff/use-agents';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';
import { hasFilters, MAX_CUSTOMER_LENGTH, type TicketFilters } from './filters';
import { PRIORITY_LABELS, STATUS_LABELS } from './labels';
import { useTicketSummary } from './queries';

interface Props {
  filters: TicketFilters;
  onChange: (filters: TicketFilters) => void;
}

const statusOptions = [
  { value: '', label: 'Any status' },
  ...STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
];
const priorityOptions = [
  { value: '', label: 'Any priority' },
  ...PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value] })),
];

export function FilterBar({ filters, onChange }: Props) {
  const change = (part: Partial<TicketFilters>) => onChange({ ...filters, ...part, page: 1 });

  return (
    <search className="filters" aria-label="Filter tickets">
      <SelectField
        label="Status"
        options={statusOptions}
        value={filters.status ?? ''}
        onChange={(event) => change({ status: (event.target.value || undefined) as Status })}
      />
      <SelectField
        label="Priority"
        options={priorityOptions}
        value={filters.priority ?? ''}
        onChange={(event) => change({ priority: (event.target.value || undefined) as Priority })}
      />
      <AgentFilter value={filters.agentId} onChange={(agentId) => change({ agentId })} />
      {/* The key puts the address's text back in the boxes after Back, Forward or Clear. */}
      <TextFilters
        key={`${filters.customer}/${filters.ticketNumber}`}
        filters={filters}
        onApply={change}
      />
      {hasFilters(filters) && (
        <button
          className="button button-quiet"
          onClick={() =>
            change({
              ticketNumber: '',
              customer: '',
              status: undefined,
              priority: undefined,
              agentId: undefined,
            })
          }
        >
          Clear filters
        </button>
      )}
    </search>
  );
}

interface AgentFilterProps {
  value: number | undefined;
  onChange: (id: number | undefined) => void;
}

function AgentFilter({ value, onChange }: AgentFilterProps) {
  const { role, userId } = useSession();
  const { agents, agentName } = useAgents();
  const ids = new Set(agents.map((agent) => agent.id));
  if (role === 'agent') ids.add(userId);
  // An address can name an agent who is not in the list. The box still has to show it.
  if (value) ids.add(value);

  const options = [
    { value: '', label: 'Anyone' },
    ...[...ids]
      .map((id) => ({ value: String(id), label: agentName(id) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];
  return (
    <SelectField
      label="Assigned to"
      options={options}
      value={value ?? ''}
      onChange={(event) => onChange(Number(event.target.value) || undefined)}
    />
  );
}

interface TextFiltersProps {
  filters: TicketFilters;
  onApply: (part: Partial<TicketFilters>) => void;
}

function TextFilters({ filters, onApply }: TextFiltersProps) {
  const [customer, setCustomer] = useState(filters.customer);
  const [ticketNumber, setTicketNumber] = useState(filters.ticketNumber);
  const { data: summary } = useTicketSummary();
  const listId = useId();
  const badNumber = ticketNumber !== '' && !/^[0-9]{9}$/.test(ticketNumber);
  const [showBadNumber, setShowBadNumber] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setShowBadNumber(badNumber);
    if (!badNumber) onApply({ customer: customer.trim(), ticketNumber });
  }

  return (
    <form className="text-filters" onSubmit={handleSubmit} noValidate>
      {/* The API matches the whole name only, so the box suggests the names that exist. */}
      <TextField
        label="Customer (full name)"
        value={customer}
        maxLength={MAX_CUSTOMER_LENGTH}
        list={listId}
        autoComplete="off"
        onChange={(event) => setCustomer(event.target.value)}
      />
      <datalist id={listId}>
        {Object.keys(summary?.by_customer ?? {})
          .sort((a, b) => a.localeCompare(b))
          .map((name) => (
            <option key={name} value={name} />
          ))}
      </datalist>
      <TextField
        label="Ticket number"
        value={ticketNumber}
        inputMode="numeric"
        autoComplete="off"
        error={showBadNumber && badNumber ? 'Enter all 9 digits' : undefined}
        onChange={(event) => setTicketNumber(event.target.value.trim())}
      />
      <button className="button button-quiet">Search</button>
    </form>
  );
}

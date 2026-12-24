import { Link } from 'react-router';

import type { Ticket } from '../api/types';
import { useAgents } from '../staff/use-agents';
import { DateTime } from '../ui/DateTime';
import type { SortField, TicketFilters } from './filters';
import { PRIORITY_LABELS } from './labels';
import { StatusTag } from './StatusTag';

interface Props {
  tickets: Ticket[];
  filters: TicketFilters;
  onSort: (field: SortField) => void;
}

const COLUMNS: { field: SortField; label: string; numeric?: boolean }[] = [
  { field: 'ticket_id', label: 'Ticket' },
  { field: 'customer', label: 'Customer' },
  { field: 'status', label: 'Status' },
  { field: 'priority', label: 'Priority' },
  { field: 'hours', label: 'Hours', numeric: true },
  // Sorting here would order by id number, not by the name on screen, so it is not offered.
  { field: 'assigned_agent_id', label: 'Assigned to' },
  { field: 'updated_at', label: 'Updated' },
];

export function TicketTable({ tickets, filters, onSort }: Props) {
  const { agentName } = useAgents();
  return (
    // Focusable, so the keyboard can scroll it sideways on a narrow screen.
    <div className="table-scroll" role="region" aria-label="Tickets" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {COLUMNS.map(({ field, label, numeric }) => {
              const active = filters.sort === field;
              const direction = filters.order === 'asc' ? 'ascending' : 'descending';
              return (
                <th
                  key={field}
                  scope="col"
                  className={numeric ? 'numeric' : undefined}
                  aria-sort={active ? direction : undefined}
                >
                  {field === 'assigned_agent_id' ? (
                    label
                  ) : (
                    <button className="sort" onClick={() => onSort(field)}>
                      {label}
                      <span aria-hidden="true" className="sort-mark">
                        {active ? (filters.order === 'asc' ? '▲' : '▼') : ''}
                      </span>
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id}>
              <th scope="row">
                <Link to={`/tickets/${ticket.id}`}>{ticket.ticket_id}</Link>
              </th>
              <td>{ticket.customer}</td>
              <td>
                <StatusTag status={ticket.status} />
              </td>
              <td className={`priority-${ticket.priority}`}>{PRIORITY_LABELS[ticket.priority]}</td>
              <td className="numeric">{ticket.hours}</td>
              <td className={ticket.assigned_agent_id === null ? 'quiet' : undefined}>
                {agentName(ticket.assigned_agent_id)}
              </td>
              <td className="date">
                <DateTime value={ticket.updated_at} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

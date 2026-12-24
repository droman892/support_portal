import { useId, useState } from 'react';
import { Link } from 'react-router';

import { PRIORITIES, STATUSES, type TicketSummary } from '../api/types';
import { LoadProblem } from '../ui/LoadProblem';
import { PageHeading } from '../ui/PageHeading';
import { readFilters, writeFilters, type TicketFilters } from './filters';
import { PRIORITY_LABELS, STATUS_LABELS } from './labels';
import { useTicketSummary } from './queries';

export function SummaryPage() {
  const { data, error, refetch } = useTicketSummary();
  return (
    <>
      <PageHeading title="Summary" />
      {data ? (
        <Counts summary={data} />
      ) : error ? (
        <LoadProblem what="The summary" error={error} onRetry={() => void refetch()} />
      ) : (
        <p role="status">Loading the summary</p>
      )}
    </>
  );
}

function Counts({ summary }: { summary: TicketSummary }) {
  const total = Object.values(summary.by_status).reduce((sum, count) => sum + count, 0);
  if (total === 0) {
    return (
      <p>
        There are no tickets to count yet. <Link to="/tickets/new">Create a ticket</Link>.
      </p>
    );
  }
  const customers = Object.entries(summary.by_customer).sort(
    ([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB),
  );
  return (
    <>
      <p className="summary-total">
        {total.toLocaleString()} ticket{total === 1 ? '' : 's'} in all. Choose a row to see its
        tickets.
      </p>
      <div className="summary-columns">
        <CountTable
          title="Status"
          total={total}
          rows={STATUSES.map((status) => ({
            label: STATUS_LABELS[status],
            count: summary.by_status[status] ?? 0,
            filter: { status },
          }))}
        />
        <CountTable
          title="Priority"
          total={total}
          rows={[...PRIORITIES].reverse().map((priority) => ({
            label: PRIORITY_LABELS[priority],
            count: summary.by_priority[priority] ?? 0,
            filter: { priority },
          }))}
        />
        <CountTable
          title="Customer"
          total={total}
          rows={customers.map(([customer, count]) => ({
            label: customer,
            count,
            filter: { customer },
          }))}
        />
      </div>
    </>
  );
}

interface Row {
  label: string;
  count: number;
  filter: Partial<TicketFilters>;
}

const FIRST_ROWS = 10;
const noFilters = readFilters(new URLSearchParams());

function CountTable({ title, rows, total }: { title: string; rows: Row[]; total: number }) {
  const [showAll, setShowAll] = useState(false);
  const id = useId();
  const visible = showAll ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <table className="counts" aria-labelledby={id}>
        <thead className="visually-hidden">
          <tr>
            <th scope="col">{title}</th>
            <th scope="col">Tickets</th>
          </tr>
        </thead>
        <tbody>
          {visible.map(({ label, count, filter }) => (
            <tr key={label}>
              <th scope="row">
                {count > 0 ? (
                  <Link to={`/tickets?${writeFilters({ ...noFilters, ...filter }).toString()}`}>
                    {label}
                  </Link>
                ) : (
                  label
                )}
                {/* The number says the same thing, so a screen reader skips the bar. */}
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${(count / total) * 100}%` }} />
                </span>
              </th>
              <td className="numeric">{count.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > FIRST_ROWS && (
        <button
          className="button button-quiet"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? `Show the first ${FIRST_ROWS}` : `Show all ${rows.length.toLocaleString()}`}
        </button>
      )}
    </section>
  );
}

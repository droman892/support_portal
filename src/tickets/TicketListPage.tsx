import { Link, useSearchParams } from 'react-router';

import { useSession } from '../auth/auth-context';
import { LoadProblem } from '../ui/LoadProblem';
import { PageHeading } from '../ui/PageHeading';
import { FilterBar } from './FilterBar';
import {
  hasFilters,
  PAGE_SIZE,
  readFilters,
  sortBy,
  writeFilters,
  type TicketFilters,
} from './filters';
import { useTicketPage } from './queries';
import { TicketTable } from './TicketTable';

export function TicketListPage() {
  const { role } = useSession();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const { data, error, isPlaceholderData, refetch } = useTicketPage(filters);
  const change = (next: TicketFilters) => setParams(writeFilters(next));

  return (
    <>
      <PageHeading title="Tickets">
        <div className="button-row">
          {role === 'admin' && (
            <Link to="/tickets/import" className="button button-quiet">
              Import CSV
            </Link>
          )}
          <Link to="/tickets/new" className="button">
            Create ticket
          </Link>
        </div>
      </PageHeading>
      <FilterBar filters={filters} onChange={change} />
      {error ? (
        <LoadProblem what="The tickets" error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <p role="status">Loading tickets</p>
      ) : (
        <div aria-busy={isPlaceholderData}>
          <p role="status" className="result-count">
            {isPlaceholderData ? 'Loading tickets' : describeResult(data.total, filters)}
          </p>
          {data.items.length > 0 && (
            <TicketTable
              tickets={data.items}
              filters={filters}
              onSort={(field) => change(sortBy(filters, field))}
            />
          )}
          <Pager
            page={filters.page}
            total={data.total}
            onChange={(page) => change({ ...filters, page })}
          />
        </div>
      )}
    </>
  );
}

function describeResult(total: number, filters: TicketFilters): string {
  if (total === 0) {
    return hasFilters(filters)
      ? 'No tickets match these filters. Change or clear a filter to see more.'
      : 'There are no tickets yet.';
  }
  const first = (filters.page - 1) * PAGE_SIZE + 1;
  if (first > total) return `This page is past the last of ${count(total)}.`;
  return `${first} to ${Math.min(filters.page * PAGE_SIZE, total)} of ${count(total)}`;
}

const count = (total: number) => `${total.toLocaleString()} ticket${total === 1 ? '' : 's'}`;

interface PagerProps {
  page: number;
  total: number;
  onChange: (page: number) => void;
}

function Pager({ page, total, onChange }: PagerProps) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (last === 1 && page === 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <button
        className="button button-quiet"
        disabled={page <= 1}
        onClick={() => onChange(Math.min(page - 1, last))}
      >
        Previous
      </button>
      <span>
        Page {page.toLocaleString()} of {last.toLocaleString()}
      </span>
      <button
        className="button button-quiet"
        disabled={page >= last}
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}

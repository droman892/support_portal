import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { ApiError } from '../api/client';
import type { ImportResult } from '../api/types';
import { useAuth } from '../auth/auth-context';
import { Notice, ResultNotice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { waitText } from '../ui/wait-text';
import { TICKETS_KEY } from './queries';

type Mode = 'create' | 'update';

const MAX_BYTES = 5 * 1024 * 1024;

function useImport() {
  const { api } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ file, mode }: { file: File; mode: Mode }) => {
      const body = new FormData();
      body.set('file', file);
      return api<ImportResult>('/tickets/import', { method: 'POST', query: { mode }, body });
    },
    onSettled: () => client.invalidateQueries({ queryKey: TICKETS_KEY }),
  });
}

export function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>('create');
  const [problem, setProblem] = useState<string>();
  const id = useId();
  const upload = useImport();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = !file
      ? 'Choose a CSV file'
      : file.size > MAX_BYTES
        ? 'The file is larger than 5 MB. Split it into smaller files.'
        : undefined;
    setProblem(found);
    if (file && !found) upload.mutate({ file, mode });
  }

  return (
    <>
      <PageHeading title="Import tickets" />
      {upload.data && <Report key={upload.submittedAt} result={upload.data} />}
      {upload.error && (
        <ResultNotice key={upload.submittedAt} tone="error">
          {importProblem(upload.error)}
        </ResultNotice>
      )}
      <form className="panel stack narrow" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor={id}>CSV file</label>
          <p className="field-hint" id={`${id}-hint`}>
            Up to 5 MB, with the columns ticket_id, customer, priority, status and hours
          </p>
          <input
            id={id}
            type="file"
            accept=".csv,text/csv"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-hint ${id}-error` : `${id}-hint`}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setProblem(undefined);
            }}
          />
          {problem && (
            <p className="field-error" id={`${id}-error`}>
              {problem}
            </p>
          )}
        </div>
        <fieldset className="choices">
          <legend>When a ticket number already exists</legend>
          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === 'create'}
              onChange={() => setMode('create')}
            />
            Skip the row and keep the ticket as it is
          </label>
          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === 'update'}
              onChange={() => setMode('update')}
            />
            Update the ticket from the row
          </label>
        </fieldset>
        {mode === 'update' && (
          <Notice tone="info">
            This replaces the customer, priority, hours and status of existing tickets. It cannot be
            undone here.
          </Notice>
        )}
        <div className="button-row">
          <button className="button" disabled={upload.isPending}>
            {upload.isPending ? 'Importing' : 'Import'}
          </button>
          <Link to="/tickets" className="button button-quiet">
            Back to tickets
          </Link>
        </div>
      </form>
    </>
  );
}

function importProblem(error: unknown): string {
  if (!(error instanceof ApiError)) return 'The file was not imported. Try again.';
  switch (error.status) {
    case 0:
      // The answer was lost, so the import may have worked. Running it again in "skip" mode is safe.
      return 'The ticket server did not answer in time. Check the ticket list before trying again, because the import may have finished.';
    case 422:
      return `Nothing was imported. ${error.fields[0]?.message ?? error.message}`;
    case 429:
      return `Too many imports. Try again ${waitText(error.retryAfterSeconds)}.`;
    default:
      return error.message;
  }
}

const ROWS_AT_A_TIME = 100;

function Report({ result }: { result: ImportResult }) {
  const [shown, setShown] = useState(ROWS_AT_A_TIME);
  const { total, inserted, updated, skipped, errors } = result;
  const left = errors.length - shown;
  return (
    <>
      <ResultNotice tone={skipped > 0 ? 'info' : 'success'}>
        <strong>Import finished.</strong> Of {rows(total)}, {inserted.toLocaleString()} added,{' '}
        {updated.toLocaleString()} updated and {skipped.toLocaleString()} skipped.
      </ResultNotice>
      {errors.length > 0 && (
        <section className="report" aria-labelledby="skipped-heading">
          <h2 id="skipped-heading">Skipped rows</h2>
          <p>Row numbers count the heading as row 1, as a spreadsheet does.</p>
          <div className="table-scroll" role="region" aria-label="Skipped rows" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col" className="numeric">
                    Row
                  </th>
                  <th scope="col">Ticket</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {errors.slice(0, shown).map((error) => (
                  <tr key={error.row_number}>
                    <th scope="row" className="numeric">
                      {error.row_number}
                    </th>
                    <td>{error.ticket_id}</td>
                    <td>{error.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {left > 0 && (
            <button
              className="button button-quiet"
              onClick={() => setShown(shown + ROWS_AT_A_TIME)}
            >
              Show {Math.min(left, ROWS_AT_A_TIME)} more of {left.toLocaleString()}
            </button>
          )}
        </section>
      )}
    </>
  );
}

const rows = (count: number) => `${count.toLocaleString()} row${count === 1 ? '' : 's'}`;

import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import type { ImportResult } from '../api/types';
import { logInAs, renderApp } from '../test/render-app';
import { server } from '../test/server';

let modes: (string | null)[] = [];
beforeEach(() => {
  modes = [];
});

const csv = new File(['ticket_id,customer,priority,status,hours\n'], 'tickets.csv', {
  type: 'text/csv',
});

function serve(answer: () => Response) {
  server.use(
    http.post('*/api/tickets/import', ({ request }) => {
      expect(request.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/);
      modes.push(new URL(request.url).searchParams.get('mode'));
      return answer();
    }),
  );
  logInAs({ role: 'admin' });
  return renderApp('/tickets/import');
}

const result = (part: Partial<ImportResult>) => () =>
  HttpResponse.json({ total: 0, inserted: 0, updated: 0, skipped: 0, errors: [], ...part });

describe('importing tickets', () => {
  it('uploads the file and reports every skipped row with its reason', async () => {
    const { user } = serve(
      result({
        total: 3,
        inserted: 2,
        skipped: 1,
        errors: [{ row_number: 4, ticket_id: '100000001', reason: 'duplicate ticket_id' }],
      }),
    );
    await user.upload(screen.getByLabelText('CSV file'), csv);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Of 3 rows, 2 added, 0 updated and 1 skipped.',
    );
    expect(screen.getByRole('row', { name: '4 100000001 duplicate ticket_id' })).toBeVisible();
    expect(modes).toEqual(['create']);
  });

  it('warns before it overwrites existing tickets', async () => {
    const { user } = serve(result({ total: 1, updated: 1 }));
    await user.click(screen.getByLabelText('Update the ticket from the row'));
    expect(screen.getByText(/cannot be undone here/)).toBeInTheDocument();
    await user.upload(screen.getByLabelText('CSV file'), csv);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByText(/Import finished/)).toBeInTheDocument();
    expect(modes).toEqual(['update']);
  });

  it('refuses a missing or oversized file before sending it', async () => {
    const { user } = serve(result({}));
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByText('Choose a CSV file')).toBeInTheDocument();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.csv', { type: 'text/csv' });
    await user.upload(screen.getByLabelText('CSV file'), big);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByText(/larger than 5 MB/)).toBeInTheDocument();
    expect(modes).toEqual([]);
  });

  it('shows a long report in parts', async () => {
    const errors = Array.from({ length: 130 }, (_, index) => ({
      row_number: index + 2,
      ticket_id: 'x',
      reason: 'must be exactly 9 digits',
    }));
    const { user } = serve(result({ total: 130, skipped: 130, errors }));
    await user.upload(screen.getByLabelText('CSV file'), csv);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    await user.click(await screen.findByRole('button', { name: 'Show 30 more of 30' }));
    expect(screen.getAllByRole('row')).toHaveLength(131);
  });

  it.each([
    [422, { detail: 'x', errors: [{ field: 'file', message: 'wrong headers' }] }, 'wrong headers'],
    [429, { detail: 'x' }, 'Too many imports. Try again in 30 seconds.'],
    [409, { detail: 'Nothing was imported, so retry it.' }, 'Nothing was imported, so retry it.'],
  ])('explains a %s', async (status, body, text) => {
    const { user } = serve(() =>
      HttpResponse.json(body, { status, headers: { 'retry-after': '30' } }),
    );
    await user.upload(screen.getByLabelText('CSV file'), csv);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('does not claim a lost answer means nothing was imported', async () => {
    const { user } = serve(() => HttpResponse.error());
    await user.upload(screen.getByLabelText('CSV file'), csv);
    await user.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('the import may have finished');
  });

  it('is offered only to admins', async () => {
    logInAs();
    renderApp('/tickets/import');
    expect(await screen.findByRole('heading', { name: 'For admins only' })).toBeInTheDocument();
  });
});

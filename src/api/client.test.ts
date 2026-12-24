import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '../test/server';
import { ApiError, createApiClient } from './client';

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await promise.then(
    () => null,
    (cause: unknown) => cause,
  );
  if (!(error instanceof ApiError)) throw new Error('expected an ApiError');
  return error;
}

describe('createApiClient', () => {
  it('sends the token and leaves empty filters out of the address', async () => {
    server.use(
      http.get('*/api/tickets', ({ request }) =>
        HttpResponse.json({
          auth: request.headers.get('authorization'),
          search: new URL(request.url).search,
        }),
      ),
    );
    const answer = await createApiClient({ token: 'abc' })('/tickets', {
      query: { status: 'open', customer: '', page: undefined },
    });
    expect(answer).toEqual({ auth: 'Bearer abc', search: '?status=open' });
  });

  it('keeps the field messages of a 422', async () => {
    server.use(
      http.post('*/api/tickets', () =>
        HttpResponse.json(
          {
            detail: 'Request validation failed',
            errors: [{ field: 'hours', location: 'body', message: 'must be in steps of 0.5' }],
          },
          { status: 422 },
        ),
      ),
    );
    const error = await failureOf(createApiClient()('/tickets', { method: 'POST', body: {} }));
    expect(error.status).toBe(422);
    expect(error.fields).toEqual([{ field: 'hours', message: 'must be in steps of 0.5' }]);
  });

  it('keeps the clashing ticket of a 409', async () => {
    server.use(
      http.post('*/api/tickets', () =>
        HttpResponse.json(
          {
            detail: 'ticket_id already exists',
            errors: [{ field: 'ticket_id', value: '100000001', existing_id: 4 }],
          },
          { status: 409 },
        ),
      ),
    );
    const error = await failureOf(createApiClient()('/tickets', { method: 'POST', body: {} }));
    expect(error.existingId).toBe(4);
    expect(error.fields).toEqual([{ field: 'ticket_id', message: 'ticket_id already exists' }]);
  });

  it('hides the text of a server error but keeps its id', async () => {
    server.use(
      http.get('*/api/tickets', () =>
        HttpResponse.json({ detail: 'boom' }, { status: 500, headers: { 'x-request-id': 'r1' } }),
      ),
    );
    const error = await failureOf(createApiClient()('/tickets'));
    expect(error.message).not.toContain('boom');
    expect(error.requestId).toBe('r1');
  });

  it('reports a server that cannot be reached as status 0', async () => {
    server.use(http.get('*/api/tickets', () => HttpResponse.error()));
    expect((await failureOf(createApiClient()('/tickets'))).status).toBe(0);
  });

  it('treats a successful answer that is not JSON as a failure', async () => {
    server.use(http.get('*/api/tickets', () => HttpResponse.html('<h1>Hosting page</h1>')));
    expect((await failureOf(createApiClient()('/tickets'))).status).toBe(502);
  });

  it('says when the token stops working', async () => {
    const onUnauthorized = vi.fn();
    server.use(
      http.get('*/api/tickets', () => HttpResponse.json({ detail: 'no' }, { status: 401 })),
    );
    await failureOf(createApiClient({ token: 'abc', onUnauthorized })('/tickets'));
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
});

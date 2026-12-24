export interface FieldProblem {
  field: string;
  message: string;
}

/** Any failed call. `status` is 0 when no answer arrived at all. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    message: string,
    readonly fields: FieldProblem[] = [],
    readonly retryAfterSeconds: number | null = null,
    /** The ticket a 409 clashed with, when the API names one. */
    readonly existingId: number | null = null,
    /** Links a server error to the API's own log. */
    readonly requestId: string | null = null,
  ) {
    super(message);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  /** Sent as JSON, except a FormData, which is sent as an upload. */
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal | undefined;
}

export type ApiClient = <T>(path: string, options?: RequestOptions) => Promise<T>;

interface ClientConfig {
  token?: string;
  /** Called when the API no longer accepts the token. */
  onUnauthorized?: () => void;
}

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');

// Long, because a server on a free plan can take most of a minute to wake up.
const TIMEOUT_MS = 90_000;

export function createApiClient({ token, onUnauthorized }: ClientConfig = {}): ApiClient {
  return async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers = new Headers({ accept: 'application/json' });
    if (token) headers.set('authorization', `Bearer ${token}`);
    const isUpload = options.body instanceof FormData;
    // The browser sets the type of an upload itself, because it has to name the separator it chose.
    if (options.body !== undefined && !isUpload) headers.set('content-type', 'application/json');

    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const init: RequestInit = {
      method: options.method ?? 'GET',
      headers,
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    };
    if (options.body instanceof FormData) init.body = options.body;
    else if (options.body !== undefined) init.body = JSON.stringify(options.body);

    let response: Response;
    try {
      response = await fetch(`${BASE_URL}${path}${toQueryString(options.query)}`, init);
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new ApiError(
        0,
        'The ticket server did not answer. Check your connection and try again.',
      );
    }

    // Some changes, such as a new password, succeed without anything to send back.
    if (response.status === 204) return undefined as T;

    const body = await readJson(response);
    if (response.ok) {
      if (body === undefined)
        throw new ApiError(502, 'The ticket server sent an unreadable answer.');
      return body as T;
    }

    if (response.status === 401) onUnauthorized?.();
    throw toApiError(response, body);
  };
}

function toQueryString(query: RequestOptions['query']): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toApiError(response: Response, body: unknown): ApiError {
  const requestId = response.headers.get('x-request-id');
  if (response.status >= 500) {
    return new ApiError(
      response.status,
      'The ticket server had a problem. Try again in a moment.',
      [],
      null,
      null,
      requestId,
    );
  }

  const detail =
    isRecord(body) && typeof body.detail === 'string'
      ? body.detail
      : 'The ticket server refused the request.';
  const errors = isRecord(body) && Array.isArray(body.errors) ? body.errors.filter(isRecord) : [];
  const fields = errors.flatMap(({ field, message }) =>
    typeof field === 'string'
      ? [{ field, message: typeof message === 'string' ? message : detail }]
      : [],
  );
  const existing = errors.find(({ existing_id: id }) => typeof id === 'number')?.existing_id;
  const retryAfter = Number.parseInt(response.headers.get('retry-after') ?? '', 10);

  return new ApiError(
    response.status,
    detail,
    fields,
    Number.isNaN(retryAfter) ? null : retryAfter,
    typeof existing === 'number' ? existing : null,
    requestId,
  );
}

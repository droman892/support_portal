import { ApiError } from '../api/client';
import { Notice } from './Notice';

interface Props {
  what: string;
  error: Error;
  onRetry: () => void;
}

/** Shown in place of content that could not be loaded. */
export function LoadProblem({ what, error, onRetry }: Props) {
  const requestId = error instanceof ApiError ? error.requestId : null;
  return (
    <Notice tone="error">
      <p>
        <strong>{what} could not be loaded.</strong> {error.message}
      </p>
      {requestId && <p className="quiet">Reference for support: {requestId}</p>}
      <p>
        <button className="button button-quiet" onClick={onRetry}>
          Try again
        </button>
      </p>
    </Notice>
  );
}

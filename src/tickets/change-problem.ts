import { ApiError } from '../api/client';

/** What to tell the user when the API refuses a change to a ticket. */
export function changeProblem(error: unknown): string {
  if (!(error instanceof ApiError)) return 'The change was not saved. Try again.';
  switch (error.status) {
    case 403:
      return 'Not saved. This ticket is no longer assigned to you.';
    case 409:
      return `Not saved. ${error.message}. The ticket below is up to date now.`;
    case 422:
      return `Not saved. ${error.fields[0]?.message ?? error.message}.`;
    default:
      return `Not saved. ${error.message}`;
  }
}

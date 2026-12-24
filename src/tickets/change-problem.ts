import { ApiError } from '../api/client';

export interface Result {
  tone: 'success' | 'error';
  text: string;
}

/**
 * Reports how a change went. It waits for the change itself, because the form that started it is
 * often gone by then, and callbacks given to `mutate` are dropped along with the form.
 */
export async function reportChange(
  change: Promise<unknown>,
  successText: string,
  onResult: (result: Result) => void,
): Promise<void> {
  try {
    await change;
  } catch (error) {
    onResult({ tone: 'error', text: changeProblem(error) });
    return;
  }
  onResult({ tone: 'success', text: successText });
}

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

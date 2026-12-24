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
  explain: (error: unknown) => string,
  onResult: (result: Result) => void,
): Promise<void> {
  try {
    await change;
  } catch (error) {
    onResult({ tone: 'error', text: explain(error) });
    return;
  }
  onResult({ tone: 'success', text: successText });
}

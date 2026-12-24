/** "in 45 seconds", "in 12 minutes", or "later" when the server did not say. */
export function waitText(seconds: number | null): string {
  if (seconds === null) return 'later';
  const [count, unit] =
    seconds < 60 ? [Math.max(1, seconds), 'second'] : [Math.ceil(seconds / 60), 'minute'];
  return `in ${count} ${unit}${count === 1 ? '' : 's'}`;
}

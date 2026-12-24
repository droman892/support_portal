import { expect, it } from 'vitest';

import { waitText } from './wait-text';

it.each([
  [null, 'later'],
  [0, 'in 1 second'],
  [45, 'in 45 seconds'],
  [60, 'in 1 minute'],
  [61, 'in 2 minutes'],
])('describes a wait of %s seconds as "%s"', (seconds, text) => {
  expect(waitText(seconds)).toBe(text);
});

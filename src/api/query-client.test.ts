import { expect, it } from 'vitest';

import { ApiError } from './client';
import { shouldRetry } from './query-client';

it('repeats only failures that a second try could fix', () => {
  expect(shouldRetry(0, new ApiError(0, ''))).toBe(true);
  expect(shouldRetry(1, new ApiError(503, ''))).toBe(true);
  expect(shouldRetry(2, new ApiError(503, ''))).toBe(false);
  expect(shouldRetry(0, new ApiError(403, ''))).toBe(false);
  expect(shouldRetry(0, new Error('a bug'))).toBe(false);
});

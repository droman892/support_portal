import type { ApiError } from '../api/client';
import { waitText } from '../ui/wait-text';

export function tooManyTries(error: ApiError): string {
  return `Too many tries. Try again ${waitText(error.retryAfterSeconds)}.`;
}

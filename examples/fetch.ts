import { retry } from '@mtcxdev/retrykit';

// Retry read-only requests, not permanent client errors.
class HttpError extends Error {
  constructor(public readonly status: number) { super('HTTP ' + status); }
}
export async function getJson(url: string, signal?: AbortSignal) {
  return retry(async ({ signal }) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new HttpError(response.status);
    return response.json();
  }, {
    signal,
    retries: 3,
    strategy: 'exponential',
    jitter: 'full',
    shouldRetry: error => error instanceof HttpError
      ? error.status === 429 || error.status >= 500
      : error instanceof TypeError
  });
}

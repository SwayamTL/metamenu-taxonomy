import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';
import { staleTimes } from './queries';

/** Retry network hiccups and 5xx twice; a 4xx won't change on retry. */
function shouldRetry(failureCount: number, error: unknown) {
  if (error instanceof ApiError && error.status < 500) return false;
  return failureCount < 2;
}

/**
 * The app's one QueryClient. Per-query freshness lives in `queries.ts`; these are the fallbacks.
 * Tests pass `{ test: true }`: no retries, so a failing request fails the test at once.
 */
export function createQueryClient({ test = false } = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: staleTimes.edited,
        retry: test ? false : shouldRetry,
        refetchOnWindowFocus: !test,
      },
      mutations: { retry: false },
    },
  });
}

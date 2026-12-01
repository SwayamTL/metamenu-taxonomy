import createClient from 'openapi-fetch';
import type { paths } from './schema';

/**
 * Typed HTTP client for the FastAPI backend. Paths, params and bodies are checked against
 * `schema.d.ts` (generated: `pnpm gen:api`). Vite proxies /api to the backend (vite.config.ts).
 *
 * Use it through the query options in `queries.ts` and the mutations in `mutations.ts`,
 * never directly from a component: that is what keeps the cache the single source of truth.
 */
export const http = createClient<paths>({
  // Absolute, so it also works outside a browser (tests run in jsdom).
  baseUrl: new URL('/api', globalThis.location?.origin ?? 'http://localhost').href,
  // Look `fetch` up on every call, so tests can stub it after this module loads.
  fetch: (request) => globalThis.fetch(request),
});

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** True for "this thing doesn't exist" (404) and "that id makes no sense" (422). */
export const isNotFound = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 422);

function messageOf(error: unknown, fallback: string): string {
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === 'string') return detail;
  // FastAPI validation errors: [{ msg: "..." }, ...]
  if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') return detail[0].msg as string;
  return fallback;
}

/** Turn openapi-fetch's `{ data, error }` into "return the data or throw an ApiError". */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call;
  if (!response.ok || error !== undefined) {
    throw new ApiError(response.status, messageOf(error, response.statusText || 'Request failed'));
  }
  return data as T;
}

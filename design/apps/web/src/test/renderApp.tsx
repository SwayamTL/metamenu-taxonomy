import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '../api/queryClient';
import { createRoutes } from '../app/router';
import { Toaster } from '../components/Toaster';

/**
 * Render the whole app at `path`, the way main.tsx does, with a fresh cache (no retries) and an
 * in-memory router. Screens load lazily, so query with `findBy…` first.
 */
export function renderApp(path: string) {
  const queryClient = createQueryClient({ test: true });
  const router = createMemoryRouter(createRoutes(queryClient), { initialEntries: [path] });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { ...utils, router, queryClient };
}

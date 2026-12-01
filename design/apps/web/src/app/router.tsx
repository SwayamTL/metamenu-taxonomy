import type { QueryClient } from '@tanstack/react-query';
import type { LoaderFunctionArgs, RouteObject } from 'react-router';
import { projectQueries } from '../api/queries';
import { AppLayout } from '../layout/AppLayout';
import { BootScreen, RouteError, ToFirstProject, ToProjectOverview } from './RouteFallbacks';

/**
 * The app's routes. Each screen's code is a separate chunk, loaded the first time you open it.
 *
 * Loaders don't block navigation and never return data: they only start the screen's requests
 * (`prefetchQuery`) at the same moment its code starts downloading, instead of after.
 * Components then read the same queries from the cache. Fresh data isn't fetched again.
 */
export function createRoutes(queryClient: QueryClient): RouteObject[] {
  const projectIdOf = ({ params }: LoaderFunctionArgs) => Number(params.projectId);

  /** Starts one query in the background; never throws (a failure shows up in the screen). */
  const warm: QueryClient['prefetchQuery'] = queryClient.prefetchQuery.bind(queryClient);

  /** A loader that starts the queries `start` warms, then returns at once. */
  const prefetch =
    (
      start: (
        warm: QueryClient['prefetchQuery'],
        projectId: number,
        args: LoaderFunctionArgs,
      ) => void,
    ) =>
    (args: LoaderFunctionArgs) => {
      const projectId = projectIdOf(args);
      if (!Number.isNaN(projectId)) start(warm, projectId, args);
      return null;
    };

  const numberParam = (raw: string | undefined) => (raw && /^\d+$/.test(raw) ? Number(raw) : null);

  return [
    {
      path: '/projects/:projectId',
      Component: AppLayout,
      HydrateFallback: BootScreen,
      ErrorBoundary: RouteError,
      // The sidebar needs the project, its tree and the plan count on every screen.
      loader: prefetch((warm, id) => {
        void warm(projectQueries.detail(id));
        void warm(projectQueries.tree(id));
        void warm(projectQueries.planItems(id));
      }),
      children: [
        {
          ErrorBoundary: RouteError,
          children: [
            {
              index: true,
              loader: prefetch((warm, id) => void warm(projectQueries.overview(id))),
              lazy: { Component: async () => (await import('../pages/OverviewPage')).OverviewPage },
            },
            {
              path: 'competitors',
              loader: prefetch((warm, id) => void warm(projectQueries.competitors(id))),
              lazy: {
                Component: async () => (await import('../pages/CompetitorsPage')).CompetitorsPage,
              },
            },
            {
              path: 'categories/:categoryId?',
              loader: prefetch((warm, id) => {
                void warm(projectQueries.tree(id));
                void warm(projectQueries.recommendations(id));
              }),
              lazy: { Component: async () => (await import('../pages/CategoryPage')).CategoryPage },
            },
            {
              path: 'subcategories/:subcategoryId',
              loader: prefetch((warm, id, { params }) => {
                const sub = numberParam(params.subcategoryId);
                if (sub === null) return;
                void warm(projectQueries.subcategory(id, sub));
                void warm(projectQueries.pageRows(id, sub));
                void warm(projectQueries.recommendations(id));
              }),
              lazy: {
                Component: async () =>
                  (await import('../pages/subcategory/SubcategoryPage')).SubcategoryPage,
              },
            },
            {
              path: 'plan',
              lazy: {
                Component: async () => (await import('../pages/ActionPlanPage')).ActionPlanPage,
              },
            },
            {
              path: 'audit/:pageId',
              lazy: { Component: async () => (await import('../pages/AuditPage')).AuditPage },
            },
            {
              path: 'design-system',
              lazy: {
                Component: async () => (await import('../pages/DesignSystemPage')).DesignSystemPage,
              },
            },
            { path: '*', Component: ToProjectOverview },
          ],
        },
      ],
    },
    // "/" and links from before projects were in the URL (/categories/5) go to the first project.
    {
      path: '*',
      Component: ToFirstProject,
      HydrateFallback: BootScreen,
      ErrorBoundary: RouteError,
    },
  ];
}

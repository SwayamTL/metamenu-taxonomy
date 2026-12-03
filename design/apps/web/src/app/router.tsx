import type { QueryClient } from '@tanstack/react-query';
import type { LoaderFunctionArgs, RouteObject } from 'react-router';
import { projectQueries } from '../api/queries';
import { screenModules, warmScreenData } from './screens';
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

  /**
   * Loaders only start a screen's requests, so they have nothing to do when just the search params
   * change (a filter, a tab, a sort): skip them then.
   */
  const shouldRevalidate: RouteObject['shouldRevalidate'] = ({
    currentUrl,
    nextUrl,
    defaultShouldRevalidate,
  }) => currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate;

  const numberParam = (raw: string | undefined) => (raw && /^\d+$/.test(raw) ? Number(raw) : null);

  return [
    {
      path: '/projects/:projectId',
      Component: AppLayout,
      HydrateFallback: BootScreen,
      ErrorBoundary: RouteError,
      // The sidebar needs the project, its tree and the plan count on every screen.
      shouldRevalidate,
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
              shouldRevalidate,
              loader: prefetch((warm, id) => warmScreenData(warm, 'overview', id)),
              lazy: { Component: screenModules.overview },
            },
            {
              path: 'competitors',
              shouldRevalidate,
              loader: prefetch((warm, id) => warmScreenData(warm, 'competitors', id)),
              lazy: { Component: screenModules.competitors },
            },
            {
              path: 'categories',
              shouldRevalidate,
              loader: prefetch((warm, id) => warmScreenData(warm, 'categories', id)),
              lazy: { Component: screenModules.categories },
            },
            {
              path: 'categories/:categoryId',
              shouldRevalidate,
              loader: prefetch((warm, id) => warmScreenData(warm, 'category', id)),
              lazy: { Component: screenModules.category },
            },
            {
              path: 'subcategories/:subcategoryId',
              shouldRevalidate,
              loader: prefetch((warm, id, { params }) =>
                warmScreenData(warm, 'subcategory', id, numberParam(params.subcategoryId)),
              ),
              lazy: { Component: screenModules.subcategory },
            },
            {
              path: 'plan',
              shouldRevalidate,
              loader: prefetch((warm, id) => warmScreenData(warm, 'plan', id)),
              lazy: { Component: screenModules.plan },
            },
            {
              path: 'audit/:pageId',
              lazy: { Component: screenModules.audit },
            },
            {
              path: 'design-system',
              lazy: { Component: screenModules.designSystem },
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

import { queryOptions } from '@tanstack/react-query';
import { http, unwrap } from './client';

/**
 * Every server read the app makes, as TanStack Query options: one cache key per resource.
 * Screens that need the same data share one cache entry, so it's fetched once.
 *
 * Keys are hierarchical: `['projects', id, ...]` holds everything of one project, so
 * `invalidateQueries({ queryKey: keys.project(id) })` refreshes a whole project.
 * Sibling resources use distinct names (`subcategory-tree` vs `subcategory`) so that
 * invalidating one never refreshes the other by prefix.
 */
export const keys = {
  projects: () => ['projects'] as const,
  project: (projectId: number) => ['projects', projectId] as const,
  overview: (projectId: number) => ['projects', projectId, 'overview'] as const,
  competitors: (projectId: number) => ['projects', projectId, 'competitors'] as const,
  tree: (projectId: number) => ['projects', projectId, 'subcategory-tree'] as const,
  subcategory: (projectId: number, subcategoryId: number) =>
    ['projects', projectId, 'subcategory', subcategoryId] as const,
  pageRows: (projectId: number, subcategoryId: number) =>
    ['projects', projectId, 'page-rows', subcategoryId] as const,
  schema: (projectId: number, subcategoryId: number) =>
    ['projects', projectId, 'schema', subcategoryId] as const,
  recommendations: (projectId: number) => ['projects', projectId, 'recommendations'] as const,
  proposals: (projectId: number) => ['projects', projectId, 'proposals'] as const,
  planItems: (projectId: number) => ['projects', projectId, 'plan-items'] as const,
};

/**
 * How long data counts as fresh (no refetch on mount). Loaded data (crawl, DataForSEO, tree)
 * changes only when someone runs a loader; what people edit (recommendations, plan) changes often.
 */
export const staleTimes = {
  loaded: 10 * 60_000,
  edited: 30_000,
};

const path = (projectId: number) => ({ params: { path: { project_id: projectId } } });

export const projectQueries = {
  list: () =>
    queryOptions({
      queryKey: keys.projects(),
      queryFn: ({ signal }) => unwrap(http.GET('/projects', { signal })),
      staleTime: staleTimes.loaded,
    }),

  detail: (projectId: number) =>
    queryOptions({
      queryKey: keys.project(projectId),
      queryFn: ({ signal }) =>
        unwrap(http.GET('/projects/{project_id}', { ...path(projectId), signal })),
      staleTime: staleTimes.loaded,
    }),

  overview: (projectId: number) =>
    queryOptions({
      queryKey: keys.overview(projectId),
      queryFn: ({ signal }) =>
        unwrap(http.GET('/projects/{project_id}/overview', { ...path(projectId), signal })),
      staleTime: staleTimes.loaded,
    }),

  /** The client and each competitor, client first: whole-site traffic and coverage. */
  competitors: (projectId: number) =>
    queryOptions({
      queryKey: keys.competitors(projectId),
      queryFn: ({ signal }) =>
        unwrap(http.GET('/projects/{project_id}/competitors', { ...path(projectId), signal })),
      staleTime: staleTimes.loaded,
    }),

  /** The project's whole subcategory tree (flat, with parent_id). Shared by the sidebar and Categories. */
  tree: (projectId: number) =>
    queryOptions({
      queryKey: keys.tree(projectId),
      queryFn: ({ signal }) =>
        unwrap(http.GET('/projects/{project_id}/subcategories', { ...path(projectId), signal })),
      staleTime: staleTimes.loaded,
    }),

  subcategory: (projectId: number, subcategoryId: number) =>
    queryOptions({
      queryKey: keys.subcategory(projectId, subcategoryId),
      queryFn: ({ signal }) =>
        unwrap(
          http.GET('/projects/{project_id}/subcategories/{subcategory_id}', {
            params: { path: { project_id: projectId, subcategory_id: subcategoryId } },
            signal,
          }),
        ),
      staleTime: staleTimes.loaded,
    }),

  /** The Subcategory screen's page-level table: one row per topic in the subtree, a page per site. */
  pageRows: (projectId: number, subcategoryId: number) =>
    queryOptions({
      queryKey: keys.pageRows(projectId, subcategoryId),
      queryFn: ({ signal }) =>
        unwrap(
          http.GET('/projects/{project_id}/subcategories/{subcategory_id}/page-rows', {
            params: { path: { project_id: projectId, subcategory_id: subcategoryId } },
            signal,
          }),
        ),
      staleTime: staleTimes.loaded,
    }),

  /** The Schema markup card: which of the four schema.org types each site's page for the node carries. */
  schema: (projectId: number, subcategoryId: number) =>
    queryOptions({
      queryKey: keys.schema(projectId, subcategoryId),
      queryFn: ({ signal }) =>
        unwrap(
          http.GET('/projects/{project_id}/subcategories/{subcategory_id}/schema', {
            params: { path: { project_id: projectId, subcategory_id: subcategoryId } },
            signal,
          }),
        ),
      staleTime: staleTimes.loaded,
    }),

  /** The project's current recommendations, with `in_plan`. One list, filtered per screen. */
  recommendations: (projectId: number) =>
    queryOptions({
      queryKey: keys.recommendations(projectId),
      queryFn: ({ signal }) =>
        unwrap(http.GET('/projects/{project_id}/recommendations', { ...path(projectId), signal })),
      staleTime: staleTimes.edited,
    }),

  /** Every proposed subcategory, dismissed ones included (so they can be restored), the open ones first. */
  proposals: (projectId: number) =>
    queryOptions({
      queryKey: keys.proposals(projectId),
      queryFn: ({ signal }) =>
        unwrap(
          http.GET('/projects/{project_id}/proposals', {
            params: { path: { project_id: projectId }, query: { include_dismissed: true } },
            signal,
          }),
        ),
      staleTime: staleTimes.edited,
    }),
  planItems: (projectId: number) =>
    queryOptions({
      queryKey: keys.planItems(projectId),
      queryFn: ({ signal }) =>
        unwrap(http.GET('/projects/{project_id}/plan-items', { ...path(projectId), signal })),
      staleTime: staleTimes.edited,
    }),
};

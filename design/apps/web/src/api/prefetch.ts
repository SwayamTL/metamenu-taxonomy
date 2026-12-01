import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { projectQueries } from './queries';

/**
 * Start loading a subcategory's page data, e.g. when a link to it is hovered or focused, so the
 * click usually opens it instantly. Does nothing while the cached data is still fresh.
 */
export function usePrefetchSubcategory(projectId: number) {
  const queryClient = useQueryClient();
  return useCallback(
    (subcategoryId: number) => {
      void queryClient.prefetchQuery(projectQueries.subcategory(projectId, subcategoryId));
      void queryClient.prefetchQuery(projectQueries.pageRows(projectId, subcategoryId));
    },
    [queryClient, projectId],
  );
}

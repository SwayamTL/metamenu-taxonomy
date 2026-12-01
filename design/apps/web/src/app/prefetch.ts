import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useProjectId } from './project';
import { screenModules, warmScreenData, type Screen } from './screens';

/**
 * Load a screen's code and first data ahead of the click, e.g. on hover or focus of a link to it.
 * By the time the click lands, both are usually there and the screen opens at once.
 */
export function usePrefetchScreen() {
  const queryClient = useQueryClient();
  const projectId = useProjectId();
  return useCallback(
    (screen: Screen, subcategoryId?: number) => {
      // A failed chunk download is retried (and reported) by the router on the real navigation.
      screenModules[screen]().catch(() => {});
      if (!Number.isNaN(projectId)) {
        warmScreenData(
          queryClient.prefetchQuery.bind(queryClient),
          screen,
          projectId,
          subcategoryId,
        );
      }
    },
    [queryClient, projectId],
  );
}

/** onMouseEnter + onFocus props that prefetch a screen, for spreading onto a link. */
export function usePrefetchProps() {
  const prefetch = usePrefetchScreen();
  return useCallback(
    (screen: Screen, subcategoryId?: number) => ({
      onMouseEnter: () => prefetch(screen, subcategoryId),
      onFocus: () => prefetch(screen, subcategoryId),
    }),
    [prefetch],
  );
}

// Each screen's code and the data it needs first, in one place. The router loads them on navigation;
// usePrefetchScreen (app/prefetch.ts) loads them early, when a link to the screen is hovered.
import type { QueryClient } from '@tanstack/react-query';
import { projectQueries } from '../api/queries';

/** Each screen's component, loaded as its own chunk the first time it's needed. */
export const screenModules = {
  overview: async () => (await import('../pages/OverviewPage')).OverviewPage,
  competitors: async () => (await import('../pages/CompetitorsPage')).CompetitorsPage,
  categories: async () => (await import('../pages/CategoriesPage')).CategoriesPage,
  category: async () => (await import('../pages/CategoryPage')).CategoryPage,
  subcategory: async () => (await import('../pages/subcategory/SubcategoryPage')).SubcategoryPage,
  plan: async () => (await import('../pages/ActionPlanPage')).ActionPlanPage,
  audit: async () => (await import('../pages/AuditPage')).AuditPage,
  designSystem: async () => (await import('../pages/DesignSystemPage')).DesignSystemPage,
};

export type Screen = keyof typeof screenModules;

/**
 * Start loading the data a screen shows first. Never throws; queries that are still fresh in the
 * cache aren't fetched again.
 */
export function warmScreenData(
  warm: QueryClient['prefetchQuery'],
  screen: Screen,
  projectId: number,
  subcategoryId?: number | null,
) {
  switch (screen) {
    case 'overview':
      void warm(projectQueries.overview(projectId));
      return;
    case 'competitors':
      void warm(projectQueries.competitors(projectId));
      return;
    case 'categories':
      void warm(projectQueries.tree(projectId));
      void warm(projectQueries.recommendations(projectId));
      void warm(projectQueries.planItems(projectId)); // each row's own "+ Add" state
      return;
    case 'category':
      void warm(projectQueries.tree(projectId));
      void warm(projectQueries.recommendations(projectId));
      void warm(projectQueries.proposals(projectId)); // the "Proposed subcategories" card
      return;
    case 'subcategory':
      if (subcategoryId == null) return;
      void warm(projectQueries.subcategory(projectId, subcategoryId));
      void warm(projectQueries.pageRows(projectId, subcategoryId));
      void warm(projectQueries.recommendations(projectId));
      return;
    case 'plan':
      void warm(projectQueries.planItems(projectId));
      void warm(projectQueries.tree(projectId));
      return;
    default:
      return;
  }
}

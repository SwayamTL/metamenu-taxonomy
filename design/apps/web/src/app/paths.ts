/**
 * URL builders. Every screen lives under its project: /projects/:projectId/...
 * Inside a component use `useLinks()` (app/project.ts), which fills in the current project.
 */
export const paths = {
  root: '/',
  overview: (projectId: number) => `/projects/${projectId}`,
  competitors: (projectId: number) => `/projects/${projectId}/competitors`,
  /** All categories: every category under the project's root, by priority. */
  categories: (projectId: number) => `/projects/${projectId}/categories`,
  /** One category. No id = All categories, which stands for the root. */
  category: (projectId: number, id?: number | string) =>
    id == null ? `/projects/${projectId}/categories` : `/projects/${projectId}/categories/${id}`,
  subcategory: (projectId: number, id: number | string) =>
    `/projects/${projectId}/subcategories/${id}`,
  plan: (projectId: number) => `/projects/${projectId}/plan`,
  /** Page audit of one subcategory's page (sample data until the audit crawl is loaded). */
  audit: (projectId: number, subcategoryId: number | string) =>
    `/projects/${projectId}/audit/${subcategoryId}`,
  designSystem: (projectId: number) => `/projects/${projectId}/design-system`,
};

/**
 * Where a tree node opens: the root opens All categories, a category (the root's child, with
 * subcategories under it) its Category screen, every other node its Subcategory screen.
 */
export const nodeScreen = (n: { level: number; child_count: number }) =>
  n.level === 0 ? 'categories' : n.level === 1 && n.child_count > 0 ? 'category' : 'subcategory';

export function nodeHref(links: Links, n: { id: number; level: number; child_count: number }) {
  const screen = nodeScreen(n);
  return screen === 'categories'
    ? links.category()
    : screen === 'category'
      ? links.category(n.id)
      : links.subcategory(n.id);
}

type Paths = typeof paths;
type DropProject<F> = F extends (projectId: number, ...rest: infer A) => string
  ? (...rest: A) => string
  : never;

/** `paths` with the project already filled in. */
export type Links = { [K in Exclude<keyof Paths, 'root'>]: DropProject<Paths[K]> };

export function linksFor(projectId: number): Links {
  return {
    overview: () => paths.overview(projectId),
    competitors: () => paths.competitors(projectId),
    categories: () => paths.categories(projectId),
    category: (id) => paths.category(projectId, id),
    subcategory: (id) => paths.subcategory(projectId, id),
    plan: () => paths.plan(projectId),
    audit: (id) => paths.audit(projectId, id),
    designSystem: () => paths.designSystem(projectId),
  };
}

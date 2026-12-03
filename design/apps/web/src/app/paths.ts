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
  /** Mock screens link to Microwave Ovens (id 70), a real subcategory with pages on every loaded site. */
  subcategory: (projectId: number, id: number | string = 70) =>
    `/projects/${projectId}/subcategories/${id}`,
  plan: (projectId: number) => `/projects/${projectId}/plan`,
  audit: (projectId: number, id = 'french-door') => `/projects/${projectId}/audit/${id}`,
  designSystem: (projectId: number) => `/projects/${projectId}/design-system`,
};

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

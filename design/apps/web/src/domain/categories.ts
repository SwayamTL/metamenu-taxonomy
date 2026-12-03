// The All categories page: every category under the project's root, how far the client trails the
// leading site, and how urgent that makes it. Pure functions, unit-tested in categories.test.ts.
import type { PriorityTier } from '@metamenu/ui';
import type { SubcategoryNode } from '../api/types';
import { compareRow, type ProjectSite, type RowComparison } from './compare';

/** A competitor ahead by at least this many visits a month makes a category high priority. */
export const HIGH_PRIORITY_GAP = 10_000;
/** ...and by at least this many, medium priority. Anything less is low. */
export const MEDIUM_PRIORITY_GAP = 3_000;

export const priorityOrder: PriorityTier[] = ['high', 'medium', 'low', 'leads'];

/** The tier for a compared row. null = no site has traffic here, so there's nothing to rank. */
export function priorityOf(cmp: RowComparison): PriorityTier | null {
  if (cmp.leader === null) return null;
  if (cmp.leader === 0) return 'leads';
  const gap = cmp.gap ?? 0;
  if (gap >= HIGH_PRIORITY_GAP) return 'high';
  if (gap >= MEDIUM_PRIORITY_GAP) return 'medium';
  return 'low';
}

export interface CategoryRow extends RowComparison {
  node: SubcategoryNode;
  /** The department it sits in: the project's root. */
  department: string;
  /**
   * Product types anywhere under it: nodes with a product-type id (Baby), or, in a tree without ids, the
   * leaves. Our proposals are not product types yet: they are counted in `proposed`.
   */
  productTypes: number;
  /** Our proposed subcategories (placement "added") anywhere under it. */
  proposed: number;
  /** Per project site, in project order. */
  coverage: Array<{ pages: number; ranking_pages: number; traffic: number }>;
  tier: PriorityTier | null;
  /** Every site's traffic added up. */
  combined: number;
  /** The client's part of `combined`, 0 to 1. null when nobody has traffic. */
  share: number | null;
}

/** The root's direct children, each rolled up over its own subtree (the API already rolls them up). */
export function categoryRows(tree: SubcategoryNode[], sites: ProjectSite[]): CategoryRow[] {
  const root = tree.find((n) => n.parent_id === null);
  if (!root) return [];
  const kids = new Map<number, number[]>();
  for (const n of tree) {
    if (n.parent_id !== null) kids.set(n.parent_id, [...(kids.get(n.parent_id) ?? []), n.id]);
  }
  const byId = new Map(tree.map((n) => [n.id, n]));
  const descendants = (id: number): SubcategoryNode[] =>
    (kids.get(id) ?? []).flatMap((k) => [byId.get(k)!, ...descendants(k)]);
  const hasTypeIds = tree.some((n) => n.product_type_id != null);
  const isProductType = (n: SubcategoryNode) =>
    n.placement !== 'added' && (hasTypeIds ? n.product_type_id != null : !kids.has(n.id));

  return tree
    .filter((n) => n.parent_id === root.id)
    .map((n) => {
      const coverage = sites.map(
        (s) =>
          n.coverage.find((c) => c.site_id === s.site.id) ?? {
            pages: 0,
            ranking_pages: 0,
            traffic: 0,
          },
      );
      const under = descendants(n.id);
      const traffic = coverage.map((c) => c.traffic);
      const cmp = compareRow(traffic);
      const combined = traffic.reduce((a, b) => a + b, 0);
      return {
        ...cmp,
        node: n,
        department: root.display_name,
        productTypes: under.filter(isProductType).length,
        proposed: under.filter((d) => d.placement === 'added').length,
        coverage,
        tier: priorityOf(cmp),
        combined,
        share: combined > 0 ? traffic[0]! / combined : null,
      };
    });
}

export interface CategoryTotals {
  categories: number;
  /** The client's traffic over every category. */
  clientTraffic: number;
  /** Every category's gap added up. */
  gap: number;
  /** Categories where the client has the most traffic. */
  leads: number;
  /** The client's part of all sites' traffic, 0 to 1. null when nobody has traffic. */
  share: number | null;
}

export function categoryTotals(rows: CategoryRow[]): CategoryTotals {
  const clientTraffic = rows.reduce((sum, r) => sum + (r.coverage[0]?.traffic ?? 0), 0);
  const combined = rows.reduce((sum, r) => sum + r.combined, 0);
  return {
    categories: rows.length,
    clientTraffic,
    gap: rows.reduce((sum, r) => sum + (r.gap ?? 0), 0),
    leads: rows.filter((r) => r.tier === 'leads').length,
    share: combined > 0 ? clientTraffic / combined : null,
  };
}

import { describe, expect, it } from 'vitest';
import type { SubcategoryNode } from '../api/types';
import { rankingStatusOf, type ProjectSite } from '../domain/compare';
import { categoryRows } from '../domain/categories';
import { childRows } from './CategoryPage';

const site = (id: number, index: number): ProjectSite => ({
  site: { id, name: index === 0 ? 'Target' : 'Walmart', domain_name: '' },
  index,
  color: '',
  you: index === 0,
});
const sites = [site(1, 0), site(2, 1)];

/** [pages, ranking pages, traffic] for Target, then Walmart. */
type Numbers = [number, number, number];
const node = (
  id: number,
  parent_id: number | null,
  level: number,
  target: Numbers,
  walmart: Numbers,
  extra: Partial<SubcategoryNode> = {},
): SubcategoryNode =>
  ({
    id,
    parent_id,
    level,
    name: `Node ${id}`,
    display_name: `Node ${id}`,
    child_count: 0,
    status: 'potential',
    placement: 'same',
    product_type_id: null,
    url: null,
    keywords: { search_volume: 0 },
    coverage: [target, walmart].map(([pages, ranking_pages, traffic], i) => ({
      site_id: i + 1,
      role: i === 0 ? 'client' : 'competitor',
      pages,
      ranking_pages,
      traffic,
      collections: pages,
      ranking_keywords: 0,
    })),
    ...extra,
  }) as unknown as SubcategoryNode;

describe('childRows', () => {
  // Diaper Bags: most of Target's traffic is on pages filed on the category itself.
  const tree = [
    node(1, null, 0, [10, 5, 5000], [10, 5, 5000]),
    node(13, 1, 1, [158, 46, 3947], [167, 36, 2410], { child_count: 2 }),
    node(14, 13, 2, [41, 5, 242], [45, 8, 402], { product_type_id: 'BP-1' }),
    node(15, 13, 2, [25, 5, 19], [27, 7, 135], { product_type_id: 'BP-2' }),
  ];

  it('adds a row for the pages filed on the category itself, so the rows add up to the card', () => {
    const rows = childRows(tree, tree[1]!, sites, []);
    expect(rows.map((r) => r.kind)).toEqual(['whole', 'subcategory', 'subcategory']);
    expect(rows[0]!.coverage).toEqual([
      { pages: 92, ranking_pages: 36, traffic: 3686 },
      { pages: 95, ranking_pages: 21, traffic: 1873 },
    ]);
    expect(rows[0]!.node.status).toBe('performing');
    for (const i of [0, 1]) {
      const sum = rows.reduce((s, r) => s + r.coverage[i]!.traffic, 0);
      expect(sum).toBe(tree[1]!.coverage[i]!.traffic);
    }
  });

  it('adds no such row when every page sits in a subcategory, or for the root', () => {
    const exact = [
      node(13, 1, 1, [66, 10, 261], [72, 15, 537]),
      node(14, 13, 2, [41, 5, 242], [45, 8, 402]),
      node(15, 13, 2, [25, 5, 19], [27, 7, 135]),
    ];
    expect(childRows(exact, exact[0]!, sites, []).map((r) => r.kind)).toEqual([
      'subcategory',
      'subcategory',
    ]);
    expect(childRows(tree, tree[0]!, sites, []).every((r) => r.kind === 'subcategory')).toBe(true);
  });
});

describe('rankingStatusOf', () => {
  it('follows the API rule', () => {
    expect(rankingStatusOf([{ traffic: 500 }, { traffic: 500 }])).toBe('performing');
    expect(rankingStatusOf([{ traffic: 50 }, { traffic: 400 }])).toBe('potential');
    expect(rankingStatusOf([{ traffic: 9 }, { traffic: 400 }])).toBe('not-ranking');
    expect(rankingStatusOf([null, { traffic: 400 }])).toBe('gap');
    expect(rankingStatusOf([null, null])).toBeNull();
  });
});

describe('categoryRows product types', () => {
  it('counts product types by id and our proposals apart from them', () => {
    const tree = [
      node(1, null, 0, [0, 0, 0], [0, 0, 0]),
      node(11, 1, 1, [0, 0, 0], [0, 0, 0]),
      node(20, 11, 2, [0, 0, 0], [0, 0, 0]), // a group: not a product type
      node(21, 20, 3, [0, 0, 0], [0, 0, 0], { product_type_id: 'BP-1' }),
      node(22, 20, 3, [0, 0, 0], [0, 0, 0], { product_type_id: 'BP-2' }),
      node(23, 11, 2, [0, 0, 0], [0, 0, 0], { product_type_id: 'BP-3' }),
      node(24, 23, 3, [0, 0, 0], [0, 0, 0], { placement: 'added' }),
    ];
    expect(categoryRows(tree, sites)[0]).toMatchObject({ productTypes: 3, proposed: 1 });
  });
});

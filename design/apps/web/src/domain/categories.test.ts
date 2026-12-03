import { describe, expect, it } from 'vitest';
import type { SubcategoryNode } from '../api/types';
import { categoryRows, categoryTotals, priorityOf } from './categories';
import type { ProjectSite } from './compare';

const site = (id: number, index: number): ProjectSite => ({
  site: { id, name: `Site ${id}`, domain_name: `site${id}.com` },
  index,
  color: '',
  you: index === 0,
});
const sites = [site(2, 0), site(1, 1)];

const node = (id: number, parent_id: number | null, traffic: [number, number]): SubcategoryNode =>
  ({
    id,
    parent_id,
    name: `Node ${id}`,
    display_name: `Node ${id}`,
    level: parent_id === null ? 0 : 1,
    child_count: 0,
    coverage: [
      {
        site_id: 2,
        role: 'client',
        pages: traffic[0] ? 1 : 0,
        ranking_pages: traffic[0] ? 1 : 0,
        traffic: traffic[0],
        ranking_keywords: 0,
      },
      {
        site_id: 1,
        role: 'competitor',
        pages: traffic[1] ? 1 : 0,
        ranking_pages: traffic[1] ? 1 : 0,
        traffic: traffic[1],
        ranking_keywords: 0,
      },
    ],
  }) as unknown as SubcategoryNode;

describe('priorityOf', () => {
  it('ranks by how far the leading competitor is ahead', () => {
    expect(priorityOf({ leader: 1, gap: 10_000 })).toBe('high');
    expect(priorityOf({ leader: 1, gap: 9_999 })).toBe('medium');
    expect(priorityOf({ leader: 1, gap: 3_000 })).toBe('medium');
    expect(priorityOf({ leader: 1, gap: 2_999 })).toBe('low');
    expect(priorityOf({ leader: 0, gap: 0 })).toBe('leads');
    expect(priorityOf({ leader: null, gap: 0 })).toBeNull();
  });
});

describe('categoryRows', () => {
  const tree = [
    node(1, null, [500, 900]),
    node(10, 1, [100, 12_000]),
    node(11, 1, [400, 300]),
    node(12, 1, [0, 0]),
    node(20, 10, [50, 50]),
  ];

  it("lists the root's children with their department, product types, tier and share", () => {
    const rows = categoryRows(tree, sites);
    expect(rows.map((r) => r.node.id)).toEqual([10, 11, 12]);
    const [big, ahead, empty] = rows;
    expect(big).toMatchObject({ department: 'Node 1', productTypes: 1, tier: 'high', gap: 11_900 });
    expect(big!.share).toBeCloseTo(100 / 12_100);
    expect(ahead).toMatchObject({ tier: 'leads', gap: 0, combined: 700 });
    expect(empty).toMatchObject({ tier: null, share: null, combined: 0 });
  });

  it('adds the rows up for the KPI tiles', () => {
    expect(categoryTotals(categoryRows(tree, sites))).toEqual({
      categories: 3,
      clientTraffic: 500,
      gap: 11_900,
      leads: 1,
      share: 500 / 12_800,
    });
  });
});

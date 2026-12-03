// The page-level table's view model: what each cell says, who leads each row, how rows sort and filter.
// Pure functions, unit-tested in pageRows.test.ts.
import type { RankingStatus } from '@metamenu/ui';
import type { PageRow, PageRowCell } from '../../api/types';
import { MIN_TRAFFIC, compareRow, type RowComparison } from '../../domain/compare';

/**
 * - `value`: the site has a page with traffic data.
 * - `not-ranking`: it has a page, but the page earns no traffic (under MIN_TRAFFIC visits a month).
 * - `none`: no page for this topic on that site.
 * - `no-data`: a page, but no traffic data was collected for it. Left out of the gap.
 */
export type CellState = 'value' | 'not-ranking' | 'none' | 'no-data';

export function cellState(c: PageRowCell): CellState {
  if (c.page_id === null) return 'none';
  if (c.traffic === null) return 'no-data';
  if (c.traffic < MIN_TRAFFIC) return 'not-ranking';
  return 'value';
}

/** Traffic as the comparison counts it: no page = 0, no data = unknown. */
const trafficOf = (c: PageRowCell): number | null =>
  c.page_id === null ? 0 : c.traffic === null ? null : c.traffic;

export interface TableRow extends RowComparison {
  row: PageRow;
  id: number;
  title: string;
  /** "Collection · air fryer". */
  meta: string;
  cells: Array<{ cell: PageRowCell; state: CellState; traffic: number | null }>;
  /** The client has no page: the leader's traffic is a benchmark for a new page, not a real gap. */
  benchmark: boolean;
}

const pageTypeLabels: Record<PageRow['page_type'], string> = { collection: 'Collection' };
export const pageTypeLabel = (type: PageRow['page_type']) => pageTypeLabels[type];

export function toTableRows(rows: PageRow[]): TableRow[] {
  return rows.map((row) => {
    const cmp = compareRow(row.cells.map(trafficOf));
    return {
      ...cmp,
      row,
      id: row.subcategory.id,
      title: row.subcategory.display_name ?? row.subcategory.name,
      meta: [pageTypeLabel(row.page_type), row.main_keyword].filter(Boolean).join(' · '),
      cells: row.cells.map((cell) => ({ cell, state: cellState(cell), traffic: trafficOf(cell) })),
      benchmark: row.cells[0]?.page_id === null,
    };
  });
}

export const groups: RankingStatus[] = ['performing', 'potential', 'not-ranking', 'gap'];

/** The tab to open when the URL doesn't name one: the first group with rows. */
export function firstGroup(rows: TableRow[]): RankingStatus {
  return groups.find((g) => rows.some((r) => r.row.status === g)) ?? 'performing';
}

/** `title`, `gap`, or a site column by its position (`site-0` is the client). */
export type SortKey = 'title' | 'gap' | `site-${number}`;
export type SortDir = 'asc' | 'desc';

/** Rows sorted by a column. Unknown values (no data) go last whichever way you sort. */
export function sortRows(rows: TableRow[], key: SortKey, dir: SortDir): TableRow[] {
  const value = (r: TableRow): number | string | null => {
    if (key === 'title') return r.title;
    if (key === 'gap') return r.gap;
    return r.cells[Number(key.slice(5))]?.traffic ?? null;
  };
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    const cmp = typeof va === 'string' ? va.localeCompare(String(vb)) : va - (vb as number);
    return sign * cmp || a.title.localeCompare(b.title);
  });
}

/** Does the row match the search box? Topic, main keyword or any site's URL. */
export function matchesQuery(r: TableRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [r.title, r.row.main_keyword ?? '', ...r.row.cells.map((c) => c.url ?? '')]
    .join(' ')
    .toLowerCase()
    .includes(q);
}

/** "sort=gap:desc" in the URL. */
export function parseSort(raw: string): { key: SortKey; dir: SortDir } | undefined {
  const m = /^(title|gap|site-\d+):(asc|desc)$/.exec(raw);
  return m ? { key: m[1] as SortKey, dir: m[2] as SortDir } : undefined;
}

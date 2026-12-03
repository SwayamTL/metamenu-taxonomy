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
  /** The API's row key: "<node id>" or "<node id>:<topic>". */
  key: string;
  /** The node the row's pages are labelled with. */
  nodeId: number;
  title: string;
  /** "Brand · pampers diapers"; the node's own row: just its keyword. */
  meta: string;
  kind: TopicKind;
  cells: Array<{ cell: PageRowCell; state: CellState; traffic: number | null }>;
  /** The client has no page: the leader's traffic is a benchmark for a new page, not a real gap. */
  benchmark: boolean;
}

/** The cell's tag when its page is a filtered view of a collection (a brand, size… filter URL). */
export const cellTag = (cell: PageRowCell) => (cell.is_filtered ? 'Filter' : undefined);

/**
 * What a row is about, for the topic filter: the node's own page (`own`), a facet (brand, size…), or `page`, a
 * page of its own a site gives a topic with no facet (Walmart's "Pampers Swaddlers").
 */
export type TopicKind = string;
const facetLabels: Record<string, string> = {
  own: 'Category pages',
  brand: 'Brand',
  size: 'Size',
  age_stage: 'Age',
  feature_claim: 'Feature',
  type: 'Type',
  color: 'Color',
  gender: 'Gender',
  deal: 'Deals',
  occasion: 'Occasion',
  theme: 'Theme',
  character: 'Character',
  material_pattern: 'Material',
  new_arrivals: 'New arrivals',
  page: 'Other pages',
  other: 'Other',
};
export const kindLabel = (kind: TopicKind) =>
  facetLabels[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1).replace(/_/g, ' ');
export const kindOf = (row: PageRow): TopicKind =>
  row.topic === null ? 'own' : (row.topic.facet_type ?? 'page');

/** The topic kinds in these rows, the node's own pages first, then the most common. */
export function kindsIn(rows: TableRow[]): TopicKind[] {
  const counts = new Map<TopicKind, number>();
  for (const r of rows) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
  return [...counts.keys()].sort(
    (a, b) =>
      Number(b === 'own') - Number(a === 'own') ||
      Number(a === 'page') - Number(b === 'page') ||
      counts.get(b)! - counts.get(a)! ||
      a.localeCompare(b),
  );
}

/** Under a cell's link: the row's other pages on that site, "+65 pages · 1.2K in all". */
export function morePagesNote(cell: PageRowCell, compact: (v: number) => string): string | undefined {
  if (cell.pages <= 1) return undefined;
  const more = `+${cell.pages - 1} ${cell.pages === 2 ? 'page' : 'pages'}`;
  return cell.row_traffic !== null && cell.row_traffic !== cell.traffic
    ? `${more} · ${compact(cell.row_traffic)} in all`
    : more;
}

export function toTableRows(rows: PageRow[]): TableRow[] {
  return rows.map((row) => {
    const cmp = compareRow(row.cells.map(trafficOf));
    const kind = kindOf(row);
    return {
      ...cmp,
      row,
      key: row.key,
      nodeId: row.subcategory.id,
      title: row.title,
      kind,
      meta: [
        kind === 'own' || kind === 'page' ? null : kindLabel(kind),
        row.main_keyword,
      ]
        .filter(Boolean)
        .join(' · '),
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
  return [r.title, r.row.subcategory.name, r.row.main_keyword ?? '', ...r.row.cells.map((c) => c.url ?? '')]
    .join(' ')
    .toLowerCase()
    .includes(q);
}

/** "sort=gap:desc" in the URL. */
export function parseSort(raw: string): { key: SortKey; dir: SortDir } | undefined {
  const m = /^(title|gap|site-\d+):(asc|desc)$/.exec(raw);
  return m ? { key: m[1] as SortKey, dir: m[2] as SortDir } : undefined;
}

import { describe, expect, it } from 'vitest';
import type { PageRow, PageRowCell } from '../../api/types';
import { cellState, firstGroup, matchesQuery, parseSort, sortRows, toTableRows } from './pageRows';

const cell = (over: Partial<PageRowCell>): PageRowCell => ({
  site_id: 1,
  page_id: 1,
  url: 'https://www.example.com/c/x',
  traffic: 100,
  ranking_keywords: 5,
  pages: 1,
  ...over,
});

const row = (
  id: number,
  name: string,
  status: PageRow['status'],
  traffic: Array<number | null | 'none'>,
): PageRow => ({
  subcategory: { id, name, display_name: name },
  status,
  page_type: 'collection',
  main_keyword: name.toLowerCase(),
  main_keyword_volume: null,
  cells: traffic.map((t, i) =>
    t === 'none'
      ? cell({
          site_id: i,
          page_id: null,
          url: null,
          traffic: null,
          ranking_keywords: null,
          pages: 0,
        })
      : cell({ site_id: i, traffic: t }),
  ),
});

describe('cellState', () => {
  it('tells apart no page, no data, a page that ranks for nothing, and a value', () => {
    expect(cellState(cell({ page_id: null, url: null, traffic: null }))).toBe('none');
    expect(cellState(cell({ traffic: null }))).toBe('no-data');
    expect(cellState(cell({ traffic: 0, ranking_keywords: 0 }))).toBe('not-ranking');
    expect(cellState(cell({ traffic: 9, ranking_keywords: 3 }))).toBe('not-ranking');
    expect(cellState(cell({ traffic: 10, ranking_keywords: 0 }))).toBe('value');
  });
});

describe('toTableRows', () => {
  it('compares with no page counted as 0 and no data left out', () => {
    const [r] = toTableRows([row(1, 'A', 'gap', ['none', 500, null])]);
    expect(r!.leader).toBe(1);
    expect(r!.gap).toBe(500);
    expect(r!.benchmark).toBe(true);
    expect(r!.meta).toBe('Collection · a');
  });

  it("has no gap when the client's own figure wasn't collected", () => {
    const [r] = toTableRows([row(1, 'A', 'potential', [null, 500, 100])]);
    expect(r!.gap).toBeNull();
  });
});

describe('sortRows', () => {
  const rows = toTableRows([
    row(1, 'Bravo', 'potential', [100, 400, 0]), // gap 300
    row(2, 'Alpha', 'potential', [900, 100, 0]), // gap 0
    row(3, 'Charlie', 'potential', [null, 50, 0]), // gap unknown
  ]);
  const names = (rs: typeof rows) => rs.map((r) => r.title);

  it('sorts by gap, unknowns last either way', () => {
    expect(names(sortRows(rows, 'gap', 'desc'))).toEqual(['Bravo', 'Alpha', 'Charlie']);
    expect(names(sortRows(rows, 'gap', 'asc'))).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('sorts by title and by a site column', () => {
    expect(names(sortRows(rows, 'title', 'asc'))).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(names(sortRows(rows, 'site-1', 'desc'))).toEqual(['Bravo', 'Alpha', 'Charlie']);
  });
});

describe('matchesQuery, firstGroup, parseSort', () => {
  const rows = toTableRows([row(1, 'Air Fryers', 'gap', ['none', 10, 20])]);

  it('matches the topic, keyword or a URL, ignoring case', () => {
    expect(matchesQuery(rows[0]!, 'FRYER')).toBe(true);
    expect(matchesQuery(rows[0]!, 'example.com/c/x')).toBe(true);
    expect(matchesQuery(rows[0]!, 'toaster')).toBe(false);
    expect(matchesQuery(rows[0]!, '  ')).toBe(true);
  });

  it('opens the first group that has rows', () => {
    expect(firstGroup(rows)).toBe('gap');
    expect(firstGroup([])).toBe('performing');
  });

  it('reads only well-formed sorts', () => {
    expect(parseSort('site-2:asc')).toEqual({ key: 'site-2', dir: 'asc' });
    expect(parseSort('gap:sideways')).toBeUndefined();
  });
});

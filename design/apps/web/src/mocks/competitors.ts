// Sample data from design-reference/Compare.dc.html (Target vs Best Buy and Walmart, Nov 2026).
// Whole-site traffic now comes from the API; page types stay sample data until we classify the
// sites' ranking pages by type.

export type PageType = 'collection' | 'product' | 'blog' | 'other';

export const pageTypes: Array<{ key: PageType; label: string }> = [
  { key: 'collection', label: 'Collection' },
  { key: 'product', label: 'Product' },
  { key: 'blog', label: 'Blog' },
  { key: 'other', label: 'Other' },
];

/** Organic traffic a month by page type. */
export const trafficMix: Array<{ name: string } & Record<PageType, number>> = [
  {
    name: 'Walmart',
    product: 98_204_100,
    collection: 61_412_800,
    blog: 4_108_300,
    other: 51_181_100,
  },
  {
    name: 'Target',
    product: 46_812_400,
    collection: 31_602_700,
    blog: 6_904_300,
    other: 13_093_200,
  },
  {
    name: 'Best Buy',
    product: 21_708_600,
    collection: 18_921_400,
    blog: 3_196_200,
    other: 8_047_700,
  },
];

/** Ranking pages by page type; each site's four types add up to its ranking pages above. */
export const rankingPagesByType: Record<PageType, Record<string, number>> = {
  collection: { Walmart: 489_330, Target: 171_080, 'Best Buy': 65_215 },
  product: { Walmart: 5_295_506, Target: 1_675_370, 'Best Buy': 436_798 },
  blog: { Walmart: 14_951, Target: 28_345, 'Best Buy': 24_208 },
  other: { Walmart: 1_012_663, Target: 229_515, 'Best Buy': 112_699 },
};

export type HistoryMetric = 'traffic' | 'pages';

const growth: Record<HistoryMetric, Record<string, number>> = {
  traffic: { Target: 0.09, Walmart: 0.06, 'Best Buy': 0.03 },
  pages: { Target: 0.12, Walmart: 0.05, 'Best Buy': 0.02 },
};
const typeAdjust: Record<PageType, number> = {
  collection: 0.02,
  product: 0,
  blog: 0.04,
  other: -0.02,
};
const typeSeed: Record<PageType, number> = { collection: 1, product: 2, blog: 3, other: 4 };
const siteSeed: Record<string, number> = { Target: 0.7, Walmart: 1.9, 'Best Buy': 3.1 };

/**
 * 24 months (Dec 2024 to Nov 2026) of one page type's organic traffic or ranking pages for a site,
 * ending at the current figures above. A smooth made-up curve, as on the board.
 */
export function pageTypeHistory(site: string, type: PageType, metric: HistoryMetric): number[] {
  const end =
    metric === 'traffic'
      ? (trafficMix.find((m) => m.name === site)?.[type] ?? 0)
      : (rankingPagesByType[type][site] ?? 0);
  const yoy = (growth[metric][site] ?? 0.05) + typeAdjust[type];
  const seed = (siteSeed[site] ?? 1) + typeSeed[type] * 1.3 + (metric === 'pages' ? 0.9 : 0);
  return Array.from({ length: 24 }, (_, i) => {
    const base = end / Math.pow(1 + yoy, (23 - i) / 12);
    const wobble =
      i === 23
        ? 0
        : Math.sin((i + 1) * 1.7 + seed) * 0.018 + Math.sin((i + 1) * 0.63 + seed * 2.1) * 0.012;
    return base * (1 + wobble);
  });
}

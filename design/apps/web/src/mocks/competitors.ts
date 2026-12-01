// Mock data from design-reference/Compare.dc.html (Target vs Best Buy and Walmart, Nov 2026).
// Replaced by the API in Phase 5.

export const youName = 'Target';

/** Whole-site organic traffic a month and ranking pages. */
export const siteTraffic = [
  { name: 'Walmart', organic: 214_906_300, pages: 6_812_450 },
  { name: 'Target', organic: 98_412_600, pages: 2_104_310 },
  { name: 'Best Buy', organic: 51_873_900, pages: 638_920 },
];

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

/** Monthly organic traffic per ranking page, by page type. */
export const trafficPerPage = trafficMix.map((row) => ({
  name: row.name,
  product: row.product / rankingPagesByType.product[row.name]!,
  collection: row.collection / rankingPagesByType.collection[row.name]!,
  blog: row.blog / rankingPagesByType.blog[row.name]!,
  other: row.other / rankingPagesByType.other[row.name]!,
}));

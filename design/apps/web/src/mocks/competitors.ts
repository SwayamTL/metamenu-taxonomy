export const youName = 'AJ Madison';

/** [site, organic traffic a month, ranking pages] */
export const siteTraffic = [
  { name: 'The Home Depot', organic: 69_689_433, pages: 1_474_306 },
  { name: "Lowe's", organic: 48_110_663, pages: 965_048 },
  { name: 'AJ Madison', organic: 379_106, pages: 22_831 },
  { name: 'Abt Electronics', organic: 361_779, pages: 26_669 },
];

export type PageType = 'collection' | 'product' | 'blog' | 'other';

export const pageTypes: Array<{ key: PageType; label: string }> = [
  { key: 'collection', label: 'Collection' },
  { key: 'product', label: 'Product' },
  { key: 'blog', label: 'Blog' },
  { key: 'other', label: 'Other' },
];

export const trafficMix: Array<{ name: string } & Record<PageType, number>> = [
  { name: 'The Home Depot', product: 8_816_863, collection: 27_482_631, blog: 4_592_860, other: 45_503_108 },
  { name: "Lowe's", product: 3_084_827, collection: 3_203_503, blog: 2_138_049, other: 41_936_397 },
  { name: 'AJ Madison', product: 286_704, collection: 18_735, blog: 6_268, other: 67_399 },
  { name: 'Abt Electronics', product: 32_409, collection: 88_219, blog: 33_667, other: 207_484 },
];

export const trafficPerPage = [
  { name: 'The Home Depot', product: 6.7, collection: 280.4, blog: 468.7, other: 805.3 },
  { name: "Lowe's", product: 3.5, collection: 52.5, blog: 281.3, other: 1585.6 },
  { name: 'AJ Madison', product: 15.2, collection: 6.4, blog: 15.3, other: 118.0 },
  { name: 'Abt Electronics', product: 1.5, collection: 26.7, blog: 52.6, other: 329.9 },
];

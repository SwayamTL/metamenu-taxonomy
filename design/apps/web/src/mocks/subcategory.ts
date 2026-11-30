import type { ElementStatus } from '@metamenu/ui';

export interface PageMatch {
  id: string;
  site: string;
  short: string;
  host: string;
  path: string;
  traffic: number;
  position: number;
  /** Match confidence in %; undefined for your own page. */
  confidence?: number;
  you?: boolean;
  candidates: Array<{ name: string; path: string; traffic: number; position: number }>;
}

export const pageMatches: PageMatch[] = [
  { id: 'you', site: 'AJ Madison (you)', short: 'AJ Madison', host: 'ajmadison.com', path: '/refrigerators/full-size/french-door', traffic: 4880, position: 18.6, you: true, candidates: [] },
  {
    id: 'hd', site: 'Home Depot', short: 'Home Depot', host: 'homedepot.com', path: '/b/Appliances-Refrigerators-French-Door-Refrigerators/N-5yc1vZc3oo', traffic: 21400, position: 2.4, confidence: 98,
    candidates: [
      { name: 'Counter Depth French Door Refrigerators', path: '/b/Appliances-Refrigerators-French-Door-Counter-Depth/N-5yc1vZc3ooZ1z0', traffic: 9800, position: 3.1 },
      { name: '4 Door French Door Refrigerators', path: '/b/Appliances-Refrigerators-French-Door-4-Door/N-5yc1vZc3ooZ1z1', traffic: 5200, position: 4.4 },
      { name: 'Smart French Door Refrigerators', path: '/b/Appliances-Refrigerators-French-Door-Smart/N-5yc1vZc3ooZ1z2', traffic: 3100, position: 6.0 },
    ],
  },
  {
    id: 'lowes', site: "Lowe's", short: "Lowe's", host: 'lowes.com', path: '/pl/refrigerators/french-door-refrigerators/4294857946', traffic: 15300, position: 3.9, confidence: 96,
    candidates: [
      { name: 'Counter Depth French Door', path: '/pl/refrigerators/french-door-counter-depth/4294857960', traffic: 7400, position: 4.0 },
      { name: '4 Door Refrigerators', path: '/pl/refrigerators/4-door-refrigerators/4294857962', traffic: 3900, position: 5.2 },
      { name: 'French Door with Ice Maker', path: '/pl/refrigerators/french-door-ice-maker/4294857964', traffic: 2100, position: 7.3 },
    ],
  },
  {
    id: 'abt', site: 'Abt', short: 'Abt', host: 'abt.com', path: '/refrigerators/bottom-freezer-french-door', traffic: 4100, position: 21.0, confidence: 71,
    candidates: [
      { name: 'French Door Refrigerators', path: '/french-door-refrigerators', traffic: 6200, position: 6.8 },
      { name: 'Counter Depth French Door', path: '/counter-depth-french-door-refrigerators', traffic: 1900, position: 11.2 },
      { name: '4 Door French Door', path: '/4-door-french-door-refrigerators', traffic: 1400, position: 9.5 },
    ],
  },
];

/** Matches at or above this confidence are accepted automatically. */
export const autoMatchThreshold = 90;

export const recommendedPath = ['Home', 'Appliances', 'Refrigerators', 'French door refrigerators'];

export const sitePaths = [
  { name: 'AJ Madison', parts: ['Home', 'Appliances', 'Refrigeration', 'Refrigerators', 'Full size', 'French door'], you: true },
  { name: 'Home Depot', parts: ['Home', 'Appliances', 'Refrigerators', 'French door refrigerators'] },
  { name: "Lowe's", parts: ['Home', 'Appliances', 'Refrigerators', 'French door refrigerators'] },
  { name: 'Abt', parts: ['Home', 'Appliances', 'Refrigerators', 'French door'] },
];

export const proposals = [
  { name: '36 inch French door refrigerators', url: '/refrigerators/french-door/36-inch', need: 'Shoppers replacing a fridge in a fixed 36 inch opening.', volume: 12100, competitors: 'Home Depot, Lowe’s, Abt' },
  { name: '4 door French door refrigerators', url: '/refrigerators/french-door/4-door', need: 'An extra flex drawer for drinks and snacks.', volume: 8100, competitors: 'Home Depot' },
  { name: 'French door refrigerators with ice maker', url: '/refrigerators/french-door/ice-maker', need: 'Shoppers who want a door dispenser or craft ice.', volume: 6600, competitors: 'Home Depot, Lowe’s' },
  { name: 'Black stainless French door refrigerators', url: '/refrigerators/french-door/black-stainless', need: 'A finish filter that competitors turn into a page.', volume: 5400, competitors: 'Lowe’s' },
];

const fdUrl = 'ajmadison.com/refrigerators/full-size/french-door';

export interface KeywordRow {
  keyword: string;
  volume: number;
  /** Positions; null = not in top 50. */
  you: number | null;
  hd: number | null;
  lowes: number | null;
  abt: number | null;
  serp: 'Organic' | 'AI Overview';
  why: string;
  url: string;
  primary?: boolean;
  branded?: boolean;
}

export const keywords: KeywordRow[] = [
  { keyword: 'french door refrigerator', volume: 74000, you: 14, hd: 2, lowes: 4, abt: 21, serp: 'Organic', why: 'Page too deep', url: fdUrl, primary: true },
  { keyword: 'best french door refrigerator', volume: 22200, you: 19, hd: 6, lowes: 9, abt: 33, serp: 'AI Overview', why: 'No buying guide', url: fdUrl },
  { keyword: 'french door refrigerator counter depth', volume: 18100, you: 12, hd: 3, lowes: 2, abt: 15, serp: 'Organic', why: 'Two pages compete', url: 'ajmadison.com/refrigerators/counter-depth' },
  { keyword: 'samsung french door refrigerator', volume: 14800, you: 16, hd: 3, lowes: 6, abt: 12, serp: 'Organic', why: 'No brand page', url: fdUrl },
  { keyword: '36 inch french door refrigerator', volume: 12100, you: 23, hd: 1, lowes: 5, abt: 18, serp: 'Organic', why: 'No subcategory page', url: 'ajmadison.com/cgi-bin/ajmadison/LRFXS2503S.html' },
  { keyword: 'french door fridge', volume: 9900, you: 21, hd: 2, lowes: 6, abt: 19, serp: 'Organic', why: 'Keyword not in title', url: fdUrl },
  { keyword: '4 door french door refrigerator', volume: 8100, you: 17, hd: 4, lowes: 7, abt: 26, serp: 'Organic', why: 'No subcategory page', url: fdUrl },
  { keyword: 'french door refrigerator with ice maker', volume: 6600, you: 28, hd: 5, lowes: 3, abt: 40, serp: 'Organic', why: 'No subcategory page', url: fdUrl },
  { keyword: 'black stainless french door refrigerator', volume: 5400, you: 24, hd: 7, lowes: 4, abt: 31, serp: 'AI Overview', why: 'No filter page', url: fdUrl },
  { keyword: 'aj madison french door refrigerators', volume: 320, you: 1, hd: null, lowes: null, abt: null, serp: 'Organic', why: 'Defend position', url: fdUrl, branded: true },
];

/** Subset of audit elements shown on the subcategory page. */
export const subcategoryElementNames = [
  'Introductory copy',
  'Buying guide',
  'FAQ section',
  'Faceted navigation',
  'Comparison tools',
  'Structured data',
];

export type { ElementStatus };

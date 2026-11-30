import type { RankingStatus } from '@metamenu/ui';

export const compareSites = [
  { name: 'AJ Madison', traffic: 38.4, pages: 312, you: true },
  { name: 'Home Depot', traffic: 118.0, pages: 1240 },
  { name: "Lowe's", traffic: 81.0, pages: 980 },
  { name: 'Abt', traffic: 21.4, pages: 410 },
];

export const trendMonths = [
  'Dec 2025', 'Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026',
  'Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026',
];

export const trendSeries = [
  { key: 'aj', label: 'AJ Madison', data: [33.1, 34.0, 32.4, 33.8, 35.2, 34.9, 36.1, 37.0, 36.2, 37.4, 38.9, 38.4] },
  { key: 'hd', label: 'Home Depot', data: [108, 112, 104, 110, 115, 113, 117, 120, 116, 119, 122, 118] },
  { key: 'lowes', label: "Lowe's", data: [76, 79, 74, 77, 80, 78, 81, 83, 80, 82, 84, 81] },
  { key: 'abt', label: 'Abt', data: [19.0, 20.0, 18.5, 19.4, 20.1, 19.8, 20.6, 21.0, 20.3, 21.2, 21.8, 21.4] },
];

export const buckets: Array<{ status: RankingStatus; count: number; traffic: string; info: string }> = [
  { status: 'performing', count: 14, traffic: '41.2K', info: 'Primary keywords rank in the top 10 on Google' },
  { status: 'potential', count: 23, traffic: '168.4K', info: 'Primary keywords rank in positions 11 to 50' },
  { status: 'not-ranking', count: 9, traffic: '37.9K', info: 'A page exists but no primary keyword ranks in the top 50' },
  { status: 'gap', count: 6, traffic: '14.6K', info: 'Competitors rank for this subcategory and you have no page' },
];

export const bucketTotals: Record<RankingStatus | 'all', number> = {
  all: 52,
  performing: 14,
  potential: 23,
  'not-ranking': 9,
  gap: 6,
};

export interface SubcategoryRow {
  name: string;
  status: RankingStatus;
  url: string;
  volume: number;
  you: number;
  topSite: string;
  top: number;
  pagesYou: number;
  pagesTop: number;
}

export const subcategories: SubcategoryRow[] = [
  { name: 'Integrated refrigerators', status: 'performing', url: '/refrigerators/integrated', volume: 48200, you: 6420, topSite: 'Home Depot', top: 5180, pagesYou: 18, pagesTop: 22 },
  { name: 'Panel ready refrigerators', status: 'performing', url: '/refrigerators/panel-ready', volume: 27100, you: 3350, topSite: 'Home Depot', top: 2960, pagesYou: 12, pagesTop: 15 },
  { name: 'Column refrigerators', status: 'performing', url: '/refrigerators/column', volume: 19800, you: 2910, topSite: "Lowe's", top: 1840, pagesYou: 9, pagesTop: 6 },
  { name: 'French door refrigerators', status: 'potential', url: '/refrigerators/full-size/french-door', volume: 184600, you: 4880, topSite: 'Home Depot', top: 21400, pagesYou: 14, pagesTop: 41 },
  { name: 'Counter depth refrigerators', status: 'potential', url: '/refrigerators/counter-depth', volume: 121400, you: 3120, topSite: "Lowe's", top: 11950, pagesYou: 11, pagesTop: 27 },
  { name: 'Side by side refrigerators', status: 'potential', url: '/refrigerators/side-by-side', volume: 96300, you: 1940, topSite: 'Home Depot', top: 9870, pagesYou: 8, pagesTop: 24 },
  { name: 'Bottom freezer refrigerators', status: 'potential', url: '/refrigerators/bottom-freezer', volume: 61500, you: 1210, topSite: "Lowe's", top: 6430, pagesYou: 7, pagesTop: 19 },
  { name: 'Top freezer refrigerators', status: 'not-ranking', url: '/refrigerators/top-freezer', volume: 58900, you: 140, topSite: 'Home Depot', top: 7860, pagesYou: 4, pagesTop: 16 },
  { name: 'Smart refrigerators', status: 'not-ranking', url: '/refrigerators/smart', volume: 33100, you: 90, topSite: 'Home Depot', top: 4210, pagesYou: 3, pagesTop: 12 },
  { name: 'Garage refrigerators', status: 'gap', url: 'No page yet', volume: 27400, you: 0, topSite: 'Home Depot', top: 3940, pagesYou: 0, pagesTop: 9 },
  { name: 'Retro refrigerators', status: 'gap', url: 'No page yet', volume: 14800, you: 0, topSite: "Lowe's", top: 2150, pagesYou: 0, pagesTop: 6 },
  { name: 'Glass door refrigerators', status: 'gap', url: 'No page yet', volume: 9900, you: 0, topSite: 'Abt', top: 1280, pagesYou: 0, pagesTop: 4 },
];

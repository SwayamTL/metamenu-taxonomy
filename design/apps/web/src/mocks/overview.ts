const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 24 months, Dec 2024 → Nov 2026. */
export const trafficMonths = Array.from({ length: 24 }, (_, i) => {
  const m = (11 + i) % 12;
  const y = 2024 + Math.floor((11 + i) / 12);
  return { short: monthNames[m]!, long: `${monthNames[m]} ${y}` };
});

export const trafficSeries = {
  organic: [352, 349, 356, 361, 358, 355, 362, 366, 360, 357, 363, 368, 365, 361, 367, 372, 370, 374, 379, 383, 380, 386, 391, 396.1],
  paid: [61, 58, 63, 66, 60, 57, 62, 67, 72, 65, 61, 63, 64, 60, 62, 66, 63, 61, 64, 68, 66, 65, 64.8, 69.2],
};

export interface Kpi {
  label: string;
  value: string;
  info: string;
  change?: { value: string; direction: 'up' | 'down' };
  split?: boolean;
}

export const kpis: Kpi[] = [
  { label: 'Total traffic', value: '465.3K', change: { value: '+8.8%', direction: 'up' }, info: 'Monthly organic and paid traffic', split: true },
  { label: 'Authority score', value: '37', info: 'Strength of your backlink profile on a 0 to 100 scale' },
  { label: 'Ranking pages', value: '22,831', info: 'Pages that rank and earn organic traffic in the US' },
  { label: 'Category pages', value: '1,936', info: 'Category and subcategory pages we found in your site tree' },
  { label: 'Organic keywords', value: '172.9K', change: { value: '−9.2%', direction: 'down' }, info: 'Keywords you rank for in the top 100' },
  { label: 'Paid keywords', value: '2K', change: { value: '+13%', direction: 'up' }, info: 'Keywords you bid on in paid search' },
  { label: 'Backlinks', value: '335.1K', info: 'Links to your site from other sites' },
  { label: 'Referring domains', value: '15.7K', info: 'Sites that link to you' },
];

export const trafficSplit = { organic: 85.1, paid: 14.9 };

export const callouts = [
  { text: 'Referring domains fell from 29K to 15.7K since July 2025.', action: 'View referring domains' },
  { text: 'Organic keywords are down 9.2% while organic traffic is up 9.1%.', action: 'View keywords' },
];

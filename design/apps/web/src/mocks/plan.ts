import type { ActionType, WorkStatus } from '@metamenu/ui';

export interface PlanAction {
  id: string;
  name: string;
  parent: string;
  type: ActionType;
  recommendation: string;
  evidence: string;
  /** Monthly search volume, formatted. */
  volume: string | null;
  /** Your traffic minus the top competitor's. */
  gap: number | null;
  owner: string;
  status: WorkStatus;
  target: 'category' | 'subcategory';
}

export const planActions: PlanAction[] = [
  { id: 'a1', name: 'French door refrigerators', parent: 'Refrigerators', type: 'structure', recommendation: 'Move directly under Refrigerators and redirect the old URL.', evidence: 'Crawl, 12 Nov', volume: '184.6K', gap: -16520, owner: 'SEO team', status: 'in-progress', target: 'subcategory' },
  { id: 'a2', name: '36 inch French door refrigerators', parent: 'French door', type: 'new-page', recommendation: 'Create a subcategory page for the 36 inch size.', evidence: '3 competitors', volume: '12.1K', gap: null, owner: 'Metamenu', status: 'todo', target: 'subcategory' },
  { id: 'a3', name: '4 door French door refrigerators', parent: 'French door', type: 'new-page', recommendation: 'Create a subcategory page for 4 door models.', evidence: '1 competitor', volume: '8.1K', gap: null, owner: 'Metamenu', status: 'todo', target: 'subcategory' },
  { id: 'a4', name: 'French door refrigerators with ice maker', parent: 'French door', type: 'new-page', recommendation: 'Create a subcategory page for ice maker models.', evidence: '2 competitors', volume: '6.6K', gap: null, owner: 'Metamenu', status: 'todo', target: 'subcategory' },
  { id: 'a5', name: 'Garage refrigerators', parent: 'Refrigerators', type: 'new-page', recommendation: 'Create a category page. Home Depot ranks with 9 pages.', evidence: 'Content gap', volume: '27.4K', gap: -3940, owner: 'Metamenu', status: 'in-progress', target: 'category' },
  { id: 'a6', name: 'Counter depth refrigerators', parent: 'Refrigerators', type: 'page-fix', recommendation: 'Merge the two counter depth URLs into one page.', evidence: '2 URLs', volume: '121.4K', gap: -8830, owner: 'SEO team', status: 'todo', target: 'category' },
  { id: 'a7', name: 'Top freezer refrigerators', parent: 'Refrigerators', type: 'page-fix', recommendation: 'Add intro copy, FAQs and the main keyword to the title.', evidence: 'Not in top 50', volume: '58.9K', gap: -7720, owner: 'Metamenu', status: 'done', target: 'category' },
  { id: 'a8', name: 'Refrigeration', parent: 'Appliances', type: 'structure', recommendation: 'Remove this level and move its 6 categories up to Appliances.', evidence: '6 categories', volume: null, gap: null, owner: 'Merchandising', status: 'todo', target: 'category' },
];

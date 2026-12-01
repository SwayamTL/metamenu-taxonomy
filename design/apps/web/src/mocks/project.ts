import type { TreeNavNode } from '@metamenu/ui';

// Mock data lifted from design-reference/*.dc.html. Replace with API data later.

export const project = {
  name: 'AJ Madison',
  domain: 'ajmadison.com',
  initials: 'AJ',
  planCount: 8,
  source: 'DataForSEO, Nov 2026',
};

export const routes = {
  overview: '/',
  competitors: '/competitors',
  // No id = the project's root category.
  category: (id?: number | string) => (id == null ? '/categories' : `/categories/${id}`),
  // Mock pages link to Microwave Ovens (id 70), a real subcategory with pages on every loaded site.
  subcategory: (id: number | string = 70) => `/subcategories/${id}`,
  plan: '/plan',
  audit: (id = 'french-door') => `/audit/${id}`,
  designSystem: '/design-system',
};

const sub = routes.subcategory();
const cat = routes.category();

export const categoryTree: TreeNavNode[] = [
  {
    id: 'appl',
    label: 'Appliances',
    meta: '214',
    href: cat,
    children: [
      {
        id: 'ref',
        label: 'Refrigerators',
        meta: '52',
        href: cat,
        children: [
          { id: 'fd', label: 'French door', href: sub },
          { id: 'cd', label: 'Counter depth', href: cat },
          { id: 'sbs', label: 'Side by side', href: cat },
          { id: 'bf', label: 'Bottom freezer', href: cat },
          { id: 'tf', label: 'Top freezer', href: cat },
          { id: 'int', label: 'Integrated', href: cat },
          { id: 'pr', label: 'Panel ready', href: cat },
          { id: 'col', label: 'Column', href: cat },
          { id: 'sm', label: 'Smart', href: cat },
          { id: 'gar', label: 'Garage', gap: true, href: sub },
          { id: 'ret', label: 'Retro', gap: true, href: sub },
          { id: 'gd', label: 'Glass door', gap: true, href: sub },
        ],
      },
      {
        id: 'cook',
        label: 'Cooking',
        meta: '64',
        href: cat,
        children: [
          { id: 'rng', label: 'Ranges', href: cat },
          { id: 'wo', label: 'Wall ovens', href: cat },
          { id: 'ct', label: 'Cooktops', href: cat },
        ],
      },
      {
        id: 'dish',
        label: 'Dishwashers',
        meta: '18',
        href: cat,
        children: [
          { id: 'bi', label: 'Built-in', href: cat },
          { id: 'dd', label: 'Drawer', href: cat },
        ],
      },
      {
        id: 'laun',
        label: 'Laundry',
        meta: '27',
        href: cat,
        children: [
          { id: 'wa', label: 'Washers', href: cat },
          { id: 'dr', label: 'Dryers', href: cat },
        ],
      },
      {
        id: 'wine',
        label: 'Wine and beverage',
        meta: '21',
        href: cat,
        children: [{ id: 'wc', label: 'Wine coolers', href: cat }],
      },
    ],
  },
  {
    id: 'out',
    label: 'Outdoor',
    meta: '46',
    href: cat,
    children: [
      { id: 'gr', label: 'Grills', href: cat },
      { id: 'or', label: 'Outdoor refrigerators', href: cat },
    ],
  },
  {
    id: 'plb',
    label: 'Plumbing',
    meta: '38',
    href: cat,
    children: [
      { id: 'ks', label: 'Kitchen sinks', href: cat },
      { id: 'kf', label: 'Kitchen faucets', href: cat },
    ],
  },
];

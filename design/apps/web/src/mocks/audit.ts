import type { ElementStatus } from '@metamenu/ui';

/** Columns of the content-element tables: the client, then competitors in project order. */
export const auditSites = ['You', 'Best Buy', 'Walmart'];
export const auditUrl = 'target.com/refrigerators/french-door';

export interface ContentElement {
  name: string;
  description: string;
  /** One status per site in `auditSites`. */
  statuses: ElementStatus[];
  fixLabel?: string;
}

const P: ElementStatus = 'present';
const H: ElementStatus = 'partial';
const M: ElementStatus = 'missing';

export const contentElements: ContentElement[] = [
  { name: 'Introductory copy', description: 'Category copy above the product grid', statuses: [M, M, M], fixLabel: 'Generate copy' },
  { name: 'Buying guide', description: 'Guidance that helps shoppers compare and choose', statuses: [P, P, P] },
  { name: 'FAQ section', description: 'Answers to common buying questions', statuses: [M, P, P], fixLabel: 'Generate FAQs' },
  { name: 'Faceted navigation', description: 'Filters for size, brand, finish and features', statuses: [P, P, P] },
  { name: 'Comparison tools', description: 'Product comparison across key specs', statuses: [H, P, P], fixLabel: 'View examples' },
  { name: 'Brand navigation', description: 'Links to brand pages within the category', statuses: [P, P, P] },
  { name: 'Internal linking', description: 'Links to related categories and guides', statuses: [P, P, P] },
  { name: 'Structured data', description: 'Only BreadcrumbList is on your page. See schema below.', statuses: [H, P, P], fixLabel: 'Add schema' },
];

export interface SchemaType {
  name: string;
  purpose: string;
  priority: string;
  status: Extract<ElementStatus, 'present' | 'missing'>;
  code: string;
}

export const schemaTypes: SchemaType[] = [
  {
    name: 'CollectionPage',
    purpose: 'Defines the page as a category page',
    priority: 'High',
    status: 'missing',
    code: '{\n  "@context": "https://schema.org",\n  "@type": "CollectionPage",\n  "name": "French Door Refrigerators",\n  "url": "https://www.target.com/refrigerators/french-door",\n  "description": "Shop French door refrigerators from top brands.",\n  "isPartOf": {\n    "@type": "WebSite",\n    "name": "Target",\n    "url": "https://www.target.com"\n  }\n}',
  },
  {
    name: 'ItemList',
    purpose: 'Helps Google understand grouped products and their order',
    priority: 'High',
    status: 'missing',
    code: '{\n  "@context": "https://schema.org",\n  "@type": "ItemList",\n  "name": "French Door Refrigerators",\n  "numberOfItems": 24,\n  "itemListElement": [\n    {\n      "@type": "ListItem",\n      "position": 1,\n      "url": "https://www.target.com/[PRODUCT URL]"\n    },\n    {\n      "@type": "ListItem",\n      "position": 2,\n      "url": "https://www.target.com/[PRODUCT URL]"\n    }\n  ]\n}',
  },
  {
    name: 'FAQPage',
    purpose: 'Expands results and answers buying questions',
    priority: 'High',
    status: 'missing',
    code: '{\n  "@context": "https://schema.org",\n  "@type": "FAQPage",\n  "mainEntity": [\n    {\n      "@type": "Question",\n      "name": "[QUESTION]",\n      "acceptedAnswer": {\n        "@type": "Answer",\n        "text": "[ANSWER]"\n      }\n    }\n  ]\n}',
  },
  {
    name: 'BreadcrumbList',
    purpose: 'Shows where the page sits in your site',
    priority: 'High',
    status: 'present',
    code: '{\n  "@context": "https://schema.org",\n  "@type": "BreadcrumbList",\n  "itemListElement": [\n    { "@type": "ListItem", "position": 1, "name": "Refrigerators", "item": "https://www.target.com/refrigerators" },\n    { "@type": "ListItem", "position": 2, "name": "French Door Refrigerators" }\n  ]\n}',
  },
];

export const technicalChecks = [
  { label: 'Indexable', passed: true, value: 'Yes', fix: '' },
  { label: 'Canonical tag', passed: true, value: 'Self referencing', fix: '' },
  { label: 'H1 tag', passed: true, value: 'French Door Refrigerators', fix: '' },
  { label: 'Title tag', passed: false, value: '71 characters', fix: 'Shorten to under 60 characters to avoid truncation' },
  { label: 'Meta description', passed: false, value: 'Missing', fix: 'Add a 140 to 160 character description' },
  { label: 'Largest Contentful Paint', passed: false, value: '3.4s', fix: 'Hero image is slow to load. Target under 2.5s.' },
];

export const linkOpportunities = [
  { from: '/refrigerators', anchor: 'French door refrigerators', visits: '38,400' },
  { from: '/blog/best-french-door-refrigerators', anchor: 'french door refrigerators', visits: '6,120' },
  { from: '/refrigerators/counter-depth', anchor: 'counter depth french door models', visits: '3,120' },
  { from: '/brands/samsung/refrigerators', anchor: 'Samsung french door refrigerators', visits: '2,480' },
];

/** The content elements the Subcategory page's audit tab shows (a subset of the full audit). */
export const subcategoryElementNames = [
  'Introductory copy',
  'Buying guide',
  'FAQ section',
  'Faceted navigation',
  'Comparison tools',
  'Structured data',
];

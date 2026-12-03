import type { ElementStatus } from '@metamenu/ui';
import type { SchemaAudit, SchemaTypeStatus } from '../api/types';

/**
 * What a site's cell in the audit tables says: the element statuses, plus "not checked" (the page's JSON-LD
 * wasn't read and the site's other pages don't settle it) and "no page" (the site has none for the node).
 */
export type CellStatus = ElementStatus | 'unknown' | 'no_page';

export interface StatusCell {
  status: CellStatus;
  /** Why, when it isn't read off the page itself: shown as a tooltip. */
  note?: string;
}

/** One type's status on one site, with a note when it was inferred or couldn't be read. */
export function schemaCell(s: SchemaTypeStatus, siteName: string): StatusCell {
  if (s.status === 'no_page')
    return { status: 'no_page', note: `${siteName} has no page for this subcategory` };
  if (s.status === 'unknown') {
    return {
      status: 'unknown',
      note: `${siteName}'s page didn't load fully when scraped, so its schema wasn't read`,
    };
  }
  if (s.basis === 'site') {
    return {
      status: s.status,
      note:
        `Inferred: ${siteName}'s page didn't load fully when scraped. ` +
        `${s.reference_with_type} of ${s.reference_pages} of its fully loaded pages like this one have it.`,
    };
  }
  return { status: s.status };
}

/** How many of the recommended types the site at `index` (0 = the client) has. */
export function presentCount(audit: SchemaAudit, index = 0): number {
  return audit.types.filter((t) => t.statuses[index]?.status === 'present').length;
}

/**
 * The "Structured data" content element for each site: present = all recommended types, missing = none,
 * partial = some. Not checked when nothing could be read; no page when the site has none.
 */
export function structuredDataCells(audit: SchemaAudit, siteNames: string[]): StatusCell[] {
  return audit.pages.map((page, i) => {
    const name = siteNames[i] ?? 'This site';
    const statuses = audit.types.map((t) => t.statuses[i]!);
    if (page.page_id == null)
      return { status: 'no_page', note: `${name} has no page for this subcategory` };
    const present = statuses.filter((s) => s.status === 'present').length;
    const unknown = statuses.filter((s) => s.status === 'unknown').length;
    const inferred = statuses.some((s) => s.basis === 'site');
    const note = inferred
      ? `Inferred: ${name}'s page didn't load fully when scraped, so this is judged on its fully loaded pages like it.`
      : undefined;
    if (unknown === statuses.length) return schemaCell(statuses[0]!, name);
    if (present === statuses.length) return { status: 'present', note };
    if (present === 0 && unknown === 0) return { status: 'missing', note };
    return { status: present === 0 ? 'unknown' : 'partial', note };
  });
}

/** The "FAQ section" content element: a page with FAQPage markup has an FAQ block. */
export function faqSectionCells(audit: SchemaAudit, siteNames: string[]): StatusCell[] {
  const faq = audit.types.find((t) => t.name === 'FAQPage');
  return audit.pages.map((_p, i) =>
    faq ? schemaCell(faq.statuses[i]!, siteNames[i] ?? 'This site') : { status: 'unknown' },
  );
}

/** The client's Structured data line: which types its page has. */
export function structuredDataSummary(audit: SchemaAudit): string {
  if (audit.pages[0]?.page_id == null) return 'You have no page for this subcategory yet.';
  const present = audit.types.filter((t) => t.statuses[0]?.status === 'present').map((t) => t.name);
  if (present.length === audit.types.length) return 'All recommended types are on your page.';
  if (present.length === 0)
    return 'None of the recommended types is on your page. See schema below.';
  const list =
    present.length === 1 ? present[0] : `${present.slice(0, -1).join(', ')} and ${present.at(-1)}`;
  return `Only ${list} ${present.length === 1 ? 'is' : 'are'} on your page. See schema below.`;
}

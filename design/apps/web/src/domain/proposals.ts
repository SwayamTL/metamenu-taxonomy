// Proposed subcategories as the screens show them (design system: ProposalCard). Pure, unit-tested.
import type { Project, Proposal } from '../api/types';

export interface ProposalView {
  proposal: Proposal;
  /** The leading competitor's page for it, as a path ("/browse/baby/diaper-fasteners/…"). */
  url: string;
  /** Why it matters, in one short line: what shoppers search and how many pages the leader has. */
  need: string;
  /** The leading competitor's monthly organic traffic to those pages. */
  traffic: number;
  /** "Walmart traffic a month". */
  trafficLabel: string;
  /** Sites that already have pages for it, client first. */
  haveAPage: string;
  accepted: boolean;
}

const shortPath = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';

export function proposalView(project: Project, p: Proposal): ProposalView {
  const names = new Map([project.client, ...project.competitors].map((s) => [s.id, s.name]));
  const top = p.sites
    .filter((s) => s.role === 'competitor' && s.pages > 0)
    .sort((a, b) => b.traffic - a.traffic)[0];
  const keyword = p.sites.find((s) => s.top_keyword)?.top_keyword;
  const have = p.sites
    .filter((s) => s.pages > 0)
    .map((s) => names.get(s.site_id) ?? `Site ${s.site_id}`);
  return {
    proposal: p,
    url: top?.main_url ? shortPath(top.main_url) : 'No page yet',
    need:
      [
        keyword ? `Shoppers search “${keyword}”.` : null,
        top
          ? `${names.get(top.site_id)} has ${top.pages} ${top.pages === 1 ? 'page' : 'pages'}.`
          : null,
      ]
        .filter(Boolean)
        .join(' ') ||
      (p.evidence ?? 'A product type the taxonomy lacks.'),
    traffic: top?.traffic ?? 0,
    trafficLabel: `${top ? names.get(top.site_id) : 'Competitor'} traffic a month`,
    haveAPage: have.length ? have.join(', ') : 'Nobody yet',
    accepted: p.state === 'accepted',
  };
}

/** The open proposals filed under one node, the strongest first (the API's order). */
export const proposalsUnder = (proposals: Proposal[], nodeId: number) =>
  proposals.filter((p) => p.parent.id === nodeId && p.state !== 'dismissed');

/** The proposals someone dismissed under one node (they can be restored). */
export const dismissedUnder = (proposals: Proposal[], nodeId: number) =>
  proposals.filter((p) => p.parent.id === nodeId && p.state === 'dismissed');

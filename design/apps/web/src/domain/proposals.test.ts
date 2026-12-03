import { describe, expect, it } from 'vitest';
import type { Project, Proposal } from '../api/types';
import { proposalView, proposalsUnder } from './proposals';

const project: Project = {
  id: 1,
  name: 'Target – Baby Products',
  client: { id: 1, domain_name: 'target.com', name: 'Target' },
  competitors: [{ id: 2, domain_name: 'walmart.com', name: 'Walmart' }],
  root_subcategory: { id: 1, name: 'Baby Products' },
};

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  id: 369,
  name: 'Diaper Fasteners',
  parent: {
    id: 40,
    name: 'Wipes & Diapering Supplies',
    display_name: 'Wipes & Diapering Supplies',
  },
  state: 'proposed',
  created_at: '2026-12-03T10:00:00Z',
  dismissed_at: null,
  recommendation_id: 7,
  title: 'Create a category page for Diaper Fasteners',
  evidence: 'Walmart ranks with 4 pages, 108 visits a month. Not a type in the taxonomy yet',
  score: 108,
  plan_item_id: null,
  sites: [
    {
      site_id: 1,
      role: 'client',
      pages: 0,
      collections: 0,
      traffic: 0,
      main_url: null,
      top_keyword: null,
    },
    {
      site_id: 2,
      role: 'competitor',
      pages: 4,
      collections: 1,
      traffic: 108,
      main_url: 'https://www.walmart.com/browse/baby/diaper-fasteners/5427_486190',
      top_keyword: 'diaper fasteners',
    },
  ],
  ...over,
});

describe('proposalView', () => {
  it("takes the leading competitor's page, traffic and the evidence", () => {
    const v = proposalView(project, proposal());
    expect(v.url).toBe('/browse/baby/diaper-fasteners/5427_486190');
    expect(v.traffic).toBe(108);
    expect(v.trafficLabel).toBe('Walmart traffic a month');
    expect(v.haveAPage).toBe('Walmart');
    expect(v.need).toBe('Shoppers search “diaper fasteners”. Walmart has 4 pages.');
    expect(v.accepted).toBe(false);
  });

  it('falls back to the evidence when no site has a page or keyword', () => {
    const none = proposal({
      sites: proposal().sites.map((s) => ({ ...s, pages: 0, traffic: 0, top_keyword: null })),
    });
    expect(proposalView(project, none).need).toMatch(/^Walmart ranks with 4 pages/);
  });

  it('is accepted when it is in the plan', () => {
    expect(proposalView(project, proposal({ state: 'accepted', plan_item_id: 3 })).accepted).toBe(
      true,
    );
  });
});

describe('proposalsUnder', () => {
  it('keeps the open proposals filed under the node', () => {
    const list = [
      proposal(),
      proposal({ id: 370, parent: { id: 41, name: 'Other' } }),
      proposal({ id: 371, state: 'dismissed' }),
    ];
    expect(proposalsUnder(list, 40).map((p) => p.id)).toEqual([369]);
  });
});

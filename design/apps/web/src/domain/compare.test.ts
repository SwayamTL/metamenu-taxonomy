import { describe, expect, it } from 'vitest';
import type { Project } from '../api/types';
import {
  MIN_TRAFFIC,
  compareRow,
  gapNote,
  projectSites,
  statusRule,
  topCompetitor,
} from './compare';

const project: Project = {
  id: 1,
  name: 'Target – Kitchen Appliances',
  client: { id: 2, domain_name: 'target.com', name: 'Target' },
  competitors: [
    { id: 1, domain_name: 'bestbuy.com', name: 'Best Buy' },
    { id: 3, domain_name: 'walmart.com', name: 'Walmart' },
  ],
  root_subcategory: { id: 1, name: 'Kitchen Appliances' },
};
const sites = projectSites(project);

describe('projectSites', () => {
  it('puts the client first, then competitors, each with its own colour', () => {
    expect(sites.map((s) => [s.site.name, s.color, s.you])).toEqual([
      ['Target', 'var(--color-site-1)', true],
      ['Best Buy', 'var(--color-site-2)', false],
      ['Walmart', 'var(--color-site-3)', false],
    ]);
  });
});

describe('compareRow', () => {
  it('leader is the site with the most traffic; gap is how far ahead it is of the client', () => {
    expect(compareRow([4880, 15300, 21400])).toEqual({ leader: 2, gap: 16520 });
  });

  it('is never negative: the gap is 0 when the client leads', () => {
    expect(compareRow([6420, 5180, 3960])).toEqual({ leader: 0, gap: 0 });
  });

  it('gives the client a tie', () => {
    expect(compareRow([500, 500, 100])).toEqual({ leader: 0, gap: 0 });
  });

  it('has no leader when nobody has traffic', () => {
    expect(compareRow([0, 0, 0])).toEqual({ leader: null, gap: 0 });
  });

  it('measures from zero when the client has no page', () => {
    expect(compareRow([0, 5200, 0])).toEqual({ leader: 1, gap: 5200 });
  });

  it("can't say the gap when the client's figure wasn't collected; such sites never lead", () => {
    expect(compareRow([null, 900, 1200])).toEqual({ leader: 2, gap: null });
    expect(compareRow([300, null, 100])).toEqual({ leader: 0, gap: 0 });
  });
});

describe('gapNote', () => {
  it('says who leads, or that nobody has traffic', () => {
    expect(gapNote({ leader: 0, gap: 0 }, sites)).toBe('Target leads');
    expect(gapNote({ leader: 2, gap: 10 }, sites)).toBe('behind Walmart');
    expect(gapNote({ leader: null, gap: 0 }, sites)).toBe('No traffic yet');
  });
});

describe('topCompetitor', () => {
  it('is the competitor with the most traffic, even when the client leads', () => {
    expect(topCompetitor([9000, 400, 1200])).toBe(2);
  });

  it('follows compareRow: no data or no traffic never counts, ties go to the earlier site', () => {
    expect(topCompetitor([100, null, 0])).toBeNull();
    expect(topCompetitor([100, 500, 500])).toBe(1);
    expect(topCompetitor([100])).toBeNull();
  });
});

describe('statusRule', () => {
  it('puts the API threshold in the not-ranking wording', () => {
    expect(statusRule('not-ranking', 'Target')).toContain(`under ${MIN_TRAFFIC} visits`);
    expect(statusRule('performing', 'Target')).toMatch(/^Target's page/);
  });
});

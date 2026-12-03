// How Metamenu compares the client with its competitors. One definition for every screen,
// so Category and Subcategory can never disagree about who leads or by how much.
import { siteColor, type RankingStatus } from '@metamenu/ui';
import type { Project, Site } from '../api/types';

/**
 * A page earning fewer organic visits a month than this counts as earning no traffic: "Not ranking".
 * Same threshold as the API's status rule (MIN_TRAFFIC in app/routers/subcategories.py).
 */
export const MIN_TRAFFIC = 10;

/**
 * How the API puts a subcategory in each bucket, in words, for bucket tooltips. The status itself is
 * decided by the API (ranking_status in app/routers/subcategories.py): traffic against the competitors.
 */
export function statusRule(status: RankingStatus, client: string): string {
  switch (status) {
    case 'performing':
      return `${client}'s page gets at least as much traffic as every competitor's`;
    case 'potential':
      return `${client}'s page has traffic, but a competitor's gets more`;
    case 'not-ranking':
      return `${client} has a page, but it earns under ${MIN_TRAFFIC} visits a month`;
    case 'gap':
      return `${client} has no page, and a competitor has one or ranks for its keywords`;
  }
}

/**
 * A status from traffic, for rows the API doesn't judge (the Category table's row for pages filed on the
 * category itself). Same rule as ranking_status in app/routers/subcategories.py, without keywords.
 * `sites` are in project order, client first; a site with no pages is `null`.
 */
export function rankingStatusOf(sites: Array<{ traffic: number } | null>): RankingStatus | null {
  const [client, ...competitors] = sites;
  const theirs = competitors.filter((c) => c !== null).map((c) => c!.traffic);
  if (client) {
    if (client.traffic < MIN_TRAFFIC) return 'not-ranking';
    return client.traffic >= Math.max(0, ...theirs) ? 'performing' : 'potential';
  }
  return theirs.length > 0 ? 'gap' : null;
}

export interface ProjectSite {
  site: Site;
  /** Position in the project: 0 = the client, then competitors in project order. */
  index: number;
  color: string;
  you: boolean;
}

/** The client first, then each competitor, each with its colour. Column and legend order everywhere. */
export function projectSites(project: Project): ProjectSite[] {
  return [project.client, ...project.competitors].map((site, index) => ({
    site,
    index,
    color: siteColor(index),
    you: index === 0,
  }));
}

export interface RowComparison {
  /** Index (in `values`) of the site with the most traffic; the client wins ties. null = nobody has any. */
  leader: number | null;
  /**
   * The leader's traffic minus the client's: how much more the leading site earns. 0 when the client
   * leads or nobody has traffic. null when the client's own figure is unknown (no data collected).
   */
  gap: number | null;
}

/**
 * Compare one row. `values` are in project order (client first); null = not collected for that site.
 * Sites without data never lead.
 */
export function compareRow(values: Array<number | null>): RowComparison {
  let leader: number | null = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined || v <= 0) continue;
    // Strictly more: on a tie the earlier site (the client comes first) keeps the lead.
    if (leader === null || v > values[leader]!) leader = i;
  }
  const client = values[0];
  if (client === null || client === undefined) return { leader, gap: null };
  if (leader === null || leader === 0) return { leader, gap: 0 };
  return { leader, gap: values[leader]! - client };
}

/**
 * The competitor with the most traffic in one row: its index in `values` (project order, client
 * first), or null when no competitor has any. Same rules as `compareRow`: sites without data or
 * traffic never count, and on a tie the earlier competitor wins.
 */
export function topCompetitor(values: Array<number | null>): number | null {
  let top: number | null = null;
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined || v <= 0) continue;
    if (top === null || v > values[top]!) top = i;
  }
  return top;
}

/** "Target leads", "behind Walmart" or "No traffic yet", for under a gap figure. */
export function gapNote(row: RowComparison, sites: ProjectSite[]): string {
  if (row.leader === null) return 'No traffic yet';
  if (row.leader === 0) return `${sites[0]!.site.name} leads`;
  return `behind ${sites[row.leader]!.site.name}`;
}

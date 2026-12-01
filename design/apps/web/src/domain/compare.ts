// How Metamenu compares the client with its competitors. One definition for every screen,
// so Category and Subcategory can never disagree about who leads or by how much.
import { siteColor } from '@metamenu/ui';
import type { Project, Site } from '../api/types';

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

/** "Target leads", "behind Walmart" or "No traffic yet", for under a gap figure. */
export function gapNote(row: RowComparison, sites: ProjectSite[]): string {
  if (row.leader === null) return 'No traffic yet';
  if (row.leader === 0) return `${sites[0]!.site.name} leads`;
  return `behind ${sites[row.leader]!.site.name}`;
}

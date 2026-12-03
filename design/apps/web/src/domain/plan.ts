// The action plan's vocabulary: the API's values (snake_case, from the database) and the UI's.
import type { ActionType, WorkStatus } from '@metamenu/ui';
import type { PlanItem, Recommendation } from '../api/types';

const actionTypes: Record<PlanItem['action_type'], ActionType> = {
  new_page: 'new-page',
  structure: 'structure',
  page_fix: 'page-fix',
};

const workStatuses: Record<PlanItem['status'], WorkStatus> = {
  todo: 'todo',
  in_progress: 'in-progress',
  done: 'done',
};

export const actionTypeOf = (item: PlanItem): ActionType => actionTypes[item.action_type];
export const workStatusOf = (item: PlanItem): WorkStatus => workStatuses[item.status];

/**
 * The recommendation behind a node's "+ Add" / "Add to action plan": a new page for the node itself, either a
 * content gap (a type the client lacks) or a proposed subcategory (a node we added). One rule for every screen.
 */
export const newPageRecOf = (recs: Recommendation[], subcategoryId: number) =>
  recs.find(
    (r) =>
      r.action_type === 'new_page' && r.subcategory.id === subcategoryId && r.proposed_name === null,
  );

/** What a category's "+ Add" puts in the plan when no recommendation covers it. */
export interface CategoryPlanInput {
  subcategoryId: number;
  name: string;
  /** The client has a page for it: improve that page; otherwise create one. */
  clientHasPage: boolean;
  /** Why, in words, e.g. "Walmart leads by 4,000". */
  evidence: string;
  /**
   * A topic inside the node (a page-level row: "Pampers Disposable Diapers"): the item is that topic's, kept apart
   * from the node's own item. Omit for the node itself.
   */
  proposedName?: string;
  /** The client's page the item is about, when it has one. */
  pageId?: number | null;
}

export function categoryPlanItem(c: CategoryPlanInput) {
  return {
    action_type: c.clientHasPage ? ('page_fix' as const) : ('new_page' as const),
    subcategory_id: c.subcategoryId,
    proposed_name: c.proposedName ?? null,
    page_id: c.pageId ?? null,
    recommendation: c.clientHasPage
      ? `Close the traffic gap on ${c.name}`
      : `Create a category page for ${c.name}`,
    evidence: c.evidence,
  };
}

/**
 * The page work planned for a node (or one topic inside it) when no recommendation covers it: its new-page or page-fix item, however it
 * was made ("+ Add" here, or copied from a recommendation an older rules run made). Structure items don't count:
 * they have their own button (the recommended breadcrumb).
 */
export const categoryItemOf = (
  items: PlanItem[] | undefined,
  subcategoryId: number,
  /** A topic row's name (`CategoryPlanInput.proposedName`); null = the node's own item. */
  proposedName: string | null = null,
) =>
  items?.find(
    (i) =>
      i.subcategory_id === subcategoryId &&
      i.proposed_name === proposedName &&
      (i.action_type === 'new_page' || i.action_type === 'page_fix'),
  );

/**
 * Why a node is in the plan, in words, for an item made without a recommendation: "Walmart leads by 4,000 visits a
 * month", "Target leads", or "No traffic yet". `leader` / `gap` come from `compareRow` (project order, client first).
 */
export function planEvidence(
  cmp: { leader: number | null; gap: number | null },
  siteNames: string[],
): string {
  if (cmp.leader === null) return 'No traffic yet';
  if (cmp.leader === 0) return `${siteNames[0]} leads`;
  return `${siteNames[cmp.leader]} leads by ${(cmp.gap ?? 0).toLocaleString('en-US')} visits a month`;
}

/** The API value for a status picked in the UI. */
export function apiStatus(status: WorkStatus): PlanItem['status'] {
  return (Object.keys(workStatuses) as Array<PlanItem['status']>).find(
    (k) => workStatuses[k] === status,
  )!;
}

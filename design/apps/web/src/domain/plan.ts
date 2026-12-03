// The action plan's vocabulary: the API's values (snake_case, from the database) and the UI's.
import type { ActionType, WorkStatus } from '@metamenu/ui';
import type { PlanItem } from '../api/types';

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

/** What a category's "+ Add" puts in the plan when no recommendation covers it. */
export interface CategoryPlanInput {
  subcategoryId: number;
  name: string;
  /** The client has a page for it: improve that page; otherwise create one. */
  clientHasPage: boolean;
  /** Why, in words, e.g. "Walmart leads by 4,000". */
  evidence: string;
}

export function categoryPlanItem(c: CategoryPlanInput) {
  return {
    action_type: c.clientHasPage ? ('page_fix' as const) : ('new_page' as const),
    subcategory_id: c.subcategoryId,
    recommendation: c.clientHasPage
      ? `Close the traffic gap on ${c.name}`
      : `Create a category page for ${c.name}`,
    evidence: c.evidence,
  };
}

/** The plan item a category's "+ Add" made (not one copied from a recommendation). */
export const categoryItemOf = (items: PlanItem[] | undefined, subcategoryId: number) =>
  items?.find((i) => i.subcategory_id === subcategoryId && i.recommendation_id === null);

/** The API value for a status picked in the UI. */
export function apiStatus(status: WorkStatus): PlanItem['status'] {
  return (Object.keys(workStatuses) as Array<PlanItem['status']>).find(
    (k) => workStatuses[k] === status,
  )!;
}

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

/** The API value for a status picked in the UI. */
export function apiStatus(status: WorkStatus): PlanItem['status'] {
  return (Object.keys(workStatuses) as Array<PlanItem['status']>).find(
    (k) => workStatuses[k] === status,
  )!;
}

import { useQuery } from '@tanstack/react-query';
import { PlanToggleButton, type PlanToggleButtonProps } from '@metamenu/ui';
import { useCategoryPlanToggle, usePlanToggle } from '../api/mutations';
import { projectQueries } from '../api/queries';
import type { Recommendation } from '../api/types';
import { useProjectId } from '../app/project';
import { categoryItemOf } from '../domain/plan';

export interface PlanNode {
  id: number;
  /** What the plan item says: "Create a category page for …" / "Close the traffic gap on …". */
  name: string;
  /** The client has a page for it: the item is a page fix; otherwise a new page. */
  clientHasPage: boolean;
  /** Why, in words ("Walmart leads by 4,000 visits a month"): `planEvidence` in domain/plan.ts. */
  evidence: string;
  /** A topic inside the node (a page-level topic row): its own item, named this. Omit for the node itself. */
  proposedName?: string;
  /** The client's page for it, when it has one. */
  pageId?: number | null;
}

type Look = Pick<
  PlanToggleButtonProps,
  'size' | 'variant' | 'withIcon' | 'addLabel' | 'addedLabel'
>;

/**
 * "+ Add" ⇄ "In plan" for any category, subcategory or page-level row, as on every board of the design.
 *
 * - When a recommendation covers the node (a content gap or a proposal: `newPageRecOf`), the button adds that
 *   recommendation, so the plan item carries its title and evidence and `in_plan` shows on every screen.
 * - Otherwise it creates the node's own item (`categoryPlanItem`): a page fix when the client has a page, a new page
 *   when it hasn't. It shows as added when the plan has any new-page or page-fix item for the node.
 * Both paths update at once and roll back with a toast on failure (api/mutations.ts).
 */
export function NodePlanButton({
  node,
  rec,
  itemName,
  addLabel = '+ Add',
  ...look
}: Look & {
  node: PlanNode;
  rec?: Recommendation;
  /** Accessible name for the row ("Car Seats: add to the action plan"); omit for a header button. */
  itemName?: string;
}) {
  const projectId = useProjectId();
  const recPlan = usePlanToggle(projectId);
  const ownPlan = useCategoryPlanToggle(projectId);
  const planItems = useQuery(projectQueries.planItems(projectId));

  if (rec) {
    return (
      <PlanToggleButton
        {...look}
        added={rec.in_plan}
        aria-busy={recPlan.isPending(rec) || undefined}
        addLabel={addLabel}
        itemName={itemName}
        onToggle={(add) => recPlan.toggle(rec, add)}
      />
    );
  }
  // Wait for the plan, so the button never says "+ Add" for something already in it.
  if (!planItems.data) return null;
  const own = categoryItemOf(planItems.data, node.id, node.proposedName ?? null);
  return (
    <PlanToggleButton
      {...look}
      added={own !== undefined}
      aria-busy={ownPlan.isPending(node.id, node.proposedName) || undefined}
      addLabel={addLabel}
      itemName={itemName}
      onToggle={(add) =>
        ownPlan.toggle(
          add || !own
            ? {
                add: true,
                input: {
                  subcategoryId: node.id,
                  name: node.name,
                  clientHasPage: node.clientHasPage,
                  evidence: node.evidence,
                  proposedName: node.proposedName,
                  pageId: node.pageId,
                },
              }
            : { add: false, item: own },
        )
      }
    />
  );
}

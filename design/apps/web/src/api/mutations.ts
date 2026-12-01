import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { toast } from '../lib/toast';
import { http, unwrap } from './client';
import { keys, projectQueries } from './queries';
import type { Recommendation } from './types';

interface PlanToggle {
  rec: Recommendation;
  add: boolean;
}

const setInPlan = (recs: Recommendation[] | undefined, recId: number, inPlan: boolean) =>
  recs?.map((r) => (r.id === recId ? { ...r, in_plan: inPlan } : r));

/**
 * "Add to plan" ⇄ "In plan" for a recommendation.
 *
 * - The button flips at once (optimistic `in_plan` in the recommendations cache).
 * - On failure only that recommendation flips back, and a toast says why.
 * - Afterwards only recommendations and plan items refetch; nothing else on screen reloads.
 * - A second click on the same recommendation while the first is in flight is ignored.
 */
export function usePlanToggle(projectId: number) {
  const queryClient = useQueryClient();
  const mutationKey = ['plan-toggle', projectId];

  const mutation = useMutation({
    mutationKey,
    mutationFn: async ({ rec, add }: PlanToggle) => {
      if (add) {
        await unwrap(
          http.POST('/projects/{project_id}/plan-items', {
            params: { path: { project_id: projectId } },
            body: { recommendation_id: rec.id },
          }),
        );
        return;
      }
      // Uses the cached plan items when they're fresh.
      const items = await queryClient.fetchQuery(projectQueries.planItems(projectId));
      const item = items.find((i) => i.recommendation_id === rec.id);
      if (item) {
        await unwrap(
          http.DELETE('/plan-items/{item_id}', { params: { path: { item_id: item.id } } }),
        );
      }
    },
    onMutate: async ({ rec, add }) => {
      const key = keys.recommendations(projectId);
      // Don't let an in-flight refetch overwrite the optimistic value.
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<Recommendation[]>(key, (recs) => setInPlan(recs, rec.id, add));
    },
    onError: (error, { rec, add }) => {
      queryClient.setQueryData<Recommendation[]>(keys.recommendations(projectId), (recs) =>
        setInPlan(recs, rec.id, !add),
      );
      toast({
        tone: 'error',
        title: add
          ? "Couldn't add it to the action plan"
          : "Couldn't remove it from the action plan",
        description: `${rec.title}: ${error.message}`,
      });
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.recommendations(projectId) }),
        queryClient.invalidateQueries({ queryKey: keys.planItems(projectId) }),
      ]),
  });

  const pendingIds = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: (m) => (m.state.variables as PlanToggle | undefined)?.rec.id,
  });

  return {
    toggle: (rec: Recommendation, add: boolean) => {
      if (!pendingIds.includes(rec.id)) mutation.mutate({ rec, add });
    },
    isPending: (rec: Recommendation) => pendingIds.includes(rec.id),
  };
}

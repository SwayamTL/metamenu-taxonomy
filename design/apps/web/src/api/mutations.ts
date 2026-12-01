import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { toast } from '../lib/toast';
import { http, unwrap } from './client';
import { keys, projectQueries } from './queries';
import type { PlanItem, Recommendation } from './types';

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

// ------------------------------------------------------------------ plan items

type PlanItemPatch = Partial<Pick<PlanItem, 'status' | 'owner'>>;

const replaceItem = (items: PlanItem[] | undefined, item: PlanItem) =>
  items?.map((i) => (i.id === item.id ? item : i));

/**
 * Change a plan item's status or owner. The row changes at once; if the server says no, only that
 * row goes back and a toast says why. Afterwards only the plan items refetch.
 */
export function useUpdatePlanItem(projectId: number) {
  const queryClient = useQueryClient();
  const key = keys.planItems(projectId);
  return useMutation({
    mutationFn: ({ item, patch }: { item: PlanItem; patch: PlanItemPatch }) =>
      unwrap(
        http.PATCH('/plan-items/{item_id}', {
          params: { path: { item_id: item.id } },
          body: patch,
        }),
      ),
    onMutate: async ({ item, patch }) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<PlanItem[]>(key, (items) =>
        replaceItem(items, { ...item, ...patch }),
      );
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<PlanItem[]>(key, (items) => replaceItem(items, saved));
    },
    onError: (error, { item }) => {
      queryClient.setQueryData<PlanItem[]>(key, (items) => replaceItem(items, item));
      toast({
        tone: 'error',
        title: "Couldn't save the change",
        description: `${item.recommendation}: ${error.message}`,
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/**
 * Remove a plan item. The row goes at once and a toast offers Undo, which adds it back with the same
 * text, status and owner. Removing changes `in_plan`, so recommendations refetch too.
 */
export function useRemovePlanItem(projectId: number) {
  const queryClient = useQueryClient();
  const key = keys.planItems(projectId);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: keys.recommendations(projectId) }),
    ]);

  const restore = useMutation({
    mutationFn: async (item: PlanItem) => {
      const created = await unwrap(
        http.POST('/projects/{project_id}/plan-items', {
          params: { path: { project_id: projectId } },
          body: item.recommendation_id
            ? {
                recommendation_id: item.recommendation_id,
                recommendation: item.recommendation,
                evidence: item.evidence,
                owner: item.owner,
              }
            : {
                action_type: item.action_type,
                subcategory_id: item.subcategory_id,
                proposed_name: item.proposed_name,
                page_id: item.page_id,
                recommendation: item.recommendation,
                evidence: item.evidence,
                owner: item.owner,
              },
        }),
      );
      // A new item starts as "To do"; put the status back.
      if (item.status === created.status) return created;
      return unwrap(
        http.PATCH('/plan-items/{item_id}', {
          params: { path: { item_id: created.id } },
          body: { status: item.status },
        }),
      );
    },
    onError: (error, item) =>
      toast({
        tone: 'error',
        title: "Couldn't put it back",
        description: `${item.recommendation}: ${error.message}`,
      }),
    onSettled: refresh,
  });

  return useMutation({
    mutationFn: (item: PlanItem) =>
      unwrap(http.DELETE('/plan-items/{item_id}', { params: { path: { item_id: item.id } } })),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<PlanItem[]>(key, (items) => items?.filter((i) => i.id !== item.id));
    },
    onSuccess: (_, item) =>
      toast({
        title: 'Removed from the action plan',
        description: item.recommendation,
        action: { label: 'Undo', onClick: () => restore.mutate(item) },
      }),
    onError: (error, item) => {
      queryClient.setQueryData<PlanItem[]>(key, (items) =>
        items && !items.some((i) => i.id === item.id) ? [...items, item] : items,
      );
      toast({
        tone: 'error',
        title: "Couldn't remove it",
        description: `${item.recommendation}: ${error.message}`,
      });
    },
    onSettled: refresh,
  });
}

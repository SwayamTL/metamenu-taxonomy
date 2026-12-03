import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { toast } from '../lib/toast';
import { http, unwrap } from './client';
import { keys, projectQueries } from './queries';
import type { PlanItem, Proposal, Recommendation } from './types';
import { categoryPlanItem, type CategoryPlanInput } from '../domain/plan';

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
      // The item copied from this recommendation, or (after a newer rules run gave it a new id) the item for
      // the same action on the same node.
      const item =
        items.find((i) => i.recommendation_id === rec.id) ??
        items.find(
          (i) =>
            i.subcategory_id === rec.subcategory.id &&
            i.action_type === rec.action_type &&
            i.proposed_name === rec.proposed_name,
        );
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
        // A proposal's state (accepted) follows its plan item.
        queryClient.invalidateQueries({ queryKey: keys.proposals(projectId) }),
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

// ------------------------------------------------------------------ category plan items

type CategoryToggle = { add: true; input: CategoryPlanInput } | { add: false; item: PlanItem };

/** What a toggle is about: a node, or one topic inside it ("12|Pampers Disposable Diapers"). */
export const planTargetKey = (subcategoryId: number, proposedName?: string | null) =>
  `${subcategoryId}|${proposedName ?? ''}`;
const targetOf = (v: CategoryToggle) =>
  v.add
    ? planTargetKey(v.input.subcategoryId, v.input.proposedName)
    : planTargetKey(v.item.subcategory_id, v.item.proposed_name);

/** The optimistic item's id until the server answers: negative, one per node or topic. */
function placeholderId(input: CategoryPlanInput): number {
  let h = 0;
  for (const ch of input.proposedName ?? '') h = (h * 31 + ch.charCodeAt(0)) % 1000;
  return -(input.subcategoryId * 1000 + h);
}

/**
 * "+ Add" ⇄ "In plan" for a category no recommendation covers: creates or removes a plan item of
 * its own (`categoryPlanItem`). The button flips at once (a placeholder item in the plan items
 * cache); on failure only that item goes back and a toast says why. Only plan items refetch.
 */
export function useCategoryPlanToggle(projectId: number) {
  const queryClient = useQueryClient();
  const key = keys.planItems(projectId);
  const mutationKey = ['category-plan-toggle', projectId];

  const mutation = useMutation({
    mutationKey,
    mutationFn: async (v: CategoryToggle) => {
      if (v.add) {
        return unwrap(
          http.POST('/projects/{project_id}/plan-items', {
            params: { path: { project_id: projectId } },
            body: categoryPlanItem(v.input),
          }),
        );
      }
      await unwrap(
        http.DELETE('/plan-items/{item_id}', { params: { path: { item_id: v.item.id } } }),
      );
      return null;
    },
    onMutate: async (v) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<PlanItem[]>(key, (items) => {
        if (!v.add) return items?.filter((i) => i.id !== v.item.id);
        const now = new Date().toISOString();
        const placeholder: PlanItem = {
          ...categoryPlanItem(v.input),
          id: placeholderId(v.input),
          project_id: projectId,
          recommendation_id: null,
          status: 'todo',
          owner: null,
          source: 'human',
          created_at: now,
          updated_at: now,
        };
        return [...(items ?? []), placeholder];
      });
    },
    onSuccess: (saved, v) => {
      if (saved && v.add) {
        queryClient.setQueryData<PlanItem[]>(key, (items) =>
          items?.map((i) => (i.id === placeholderId(v.input) ? saved : i)),
        );
      }
    },
    onError: (error, v) => {
      queryClient.setQueryData<PlanItem[]>(key, (items) => {
        if (v.add) return items?.filter((i) => i.id !== placeholderId(v.input));
        return items && !items.some((i) => i.id === v.item.id) ? [...items, v.item] : items;
      });
      toast({
        tone: 'error',
        title: v.add
          ? "Couldn't add it to the action plan"
          : "Couldn't remove it from the action plan",
        description: `${v.add ? v.input.name : v.item.recommendation}: ${error.message}`,
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const pending = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: (m) => targetOf(m.state.variables as CategoryToggle),
  });

  return {
    toggle: (v: CategoryToggle) => {
      if (!pending.includes(targetOf(v))) mutation.mutate(v);
    },
    /** `proposedName`: a topic row's name; omit for the node itself. */
    isPending: (subcategoryId: number, proposedName?: string | null) =>
      pending.includes(planTargetKey(subcategoryId, proposedName)),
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
      queryClient.invalidateQueries({ queryKey: keys.proposals(projectId) }),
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

// ------------------------------------------------------------------ proposals

type ProposalAction = 'accept' | 'unaccept' | 'dismiss' | 'restore';

const withState = (list: Proposal[] | undefined, id: number, state: Proposal['state']) =>
  list?.map((p) => (p.id === id ? { ...p, state } : p));

/**
 * Accept ⇄ un-accept, dismiss (with Undo) and restore for proposed subcategories (app/proposals.py).
 *
 * - Accepting puts a new-page item for the proposal in the action plan; un-accepting removes that item.
 * - Dismissing takes the proposal out of the tree (its pages go back to the parent); the toast's Undo restores it.
 * - The proposal's state flips at once (proposals cache); on failure it flips back and a toast says why.
 * - Afterwards what the decision changes refetches: proposals, recommendations and plan items, plus the tree
 *   and the subcategory screens when the tree changed (dismiss, restore).
 * - A second action on the same proposal while one is in flight is ignored.
 */
export function useProposalActions(projectId: number) {
  const queryClient = useQueryClient();
  const key = keys.proposals(projectId);
  const mutationKey = ['proposal', projectId];
  const path = (p: Proposal) => ({ params: { path: { project_id: projectId, node_id: p.id } } });

  const refresh = (treeChanged: boolean) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: keys.recommendations(projectId) }),
      queryClient.invalidateQueries({ queryKey: keys.planItems(projectId) }),
      ...(treeChanged
        ? [
            queryClient.invalidateQueries({ queryKey: keys.tree(projectId) }),
            queryClient.invalidateQueries({
              predicate: (q) =>
                q.queryKey[0] === 'projects' &&
                q.queryKey[1] === projectId &&
                (q.queryKey[2] === 'subcategory' || q.queryKey[2] === 'page-rows'),
            }),
          ]
        : []),
    ]);

  const mutation = useMutation({
    mutationKey,
    mutationFn: async ({ proposal, action }: { proposal: Proposal; action: ProposalAction }) => {
      switch (action) {
        case 'accept':
          return unwrap(http.POST('/projects/{project_id}/proposals/{node_id}/accept', path(proposal)));
        case 'dismiss':
          return unwrap(http.POST('/projects/{project_id}/proposals/{node_id}/dismiss', path(proposal)));
        case 'restore':
          return unwrap(http.POST('/projects/{project_id}/proposals/{node_id}/restore', path(proposal)));
        case 'unaccept': {
          // The plan item may have been made elsewhere ("+ Add" in a table): look it up by node.
          const items = await queryClient.fetchQuery(projectQueries.planItems(projectId));
          const item = items.find(
            (i) => i.subcategory_id === proposal.id && i.action_type === 'new_page',
          );
          if (item) {
            await unwrap(
              http.DELETE('/plan-items/{item_id}', { params: { path: { item_id: item.id } } }),
            );
          }
          return null;
        }
      }
    },
    onMutate: async ({ proposal, action }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const next = {
        accept: 'accepted',
        unaccept: 'proposed',
        dismiss: 'dismissed',
        restore: 'proposed',
      } as const;
      queryClient.setQueryData<Proposal[]>(key, (list) =>
        withState(list, proposal.id, next[action]),
      );
    },
    onSuccess: (_, { proposal, action }) => {
      if (action === 'dismiss') {
        toast({
          title: 'Proposal dismissed',
          description: `${proposal.name} is out of the category tree. Restore it any time from its category.`,
          action: {
            label: 'Undo',
            onClick: () => mutation.mutate({ proposal, action: 'restore' }),
          },
        });
      }
    },
    onError: (error, { proposal, action }) => {
      queryClient.setQueryData<Proposal[]>(key, (list) =>
        withState(list, proposal.id, proposal.state),
      );
      const what = {
        accept: "Couldn't add it to the action plan",
        unaccept: "Couldn't remove it from the action plan",
        dismiss: "Couldn't dismiss it",
        restore: "Couldn't restore it",
      };
      toast({ tone: 'error', title: what[action], description: `${proposal.name}: ${error.message}` });
    },
    onSettled: (_, __, { proposal, action }) => {
      if (action === 'dismiss') {
        // It left the tree: drop its own screens' data rather than refetch it (that would 404).
        queryClient.removeQueries({ queryKey: keys.subcategory(projectId, proposal.id) });
        queryClient.removeQueries({ queryKey: keys.pageRows(projectId, proposal.id) });
      }
      return refresh(action === 'dismiss' || action === 'restore');
    },
  });

  const pendingIds = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: (m) => (m.state.variables as { proposal: Proposal } | undefined)?.proposal.id,
  });
  const run = (proposal: Proposal, action: ProposalAction) => {
    if (!pendingIds.includes(proposal.id)) mutation.mutate({ proposal, action });
  };

  return {
    /** Accept (add to the plan) or take it out of the plan again. */
    toggle: (proposal: Proposal, add: boolean) => run(proposal, add ? 'accept' : 'unaccept'),
    dismiss: (proposal: Proposal) => run(proposal, 'dismiss'),
    restore: (proposal: Proposal) => run(proposal, 'restore'),
    isPending: (proposal: Proposal) => pendingIds.includes(proposal.id),
  };
}

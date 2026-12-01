import { createContext, useContext, useEffect, useState } from 'react';
import type { PlanItem, Project, Recommendation } from './types';

/** Vite proxies /api to the FastAPI backend (see vite.config.ts). */
const BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { detail?: string } | null;
    throw new ApiError(res.status, body?.detail ?? res.statusText);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

interface ApiState<T> {
  data?: T;
  error?: Error;
  path?: string;
}

/**
 * GET `path` and re-fetch when it changes. Pass null to skip (e.g. while an id is unknown).
 * `reload()` re-fetches and keeps the old data on screen until the new data arrives.
 */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<ApiState<T>>({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    api<T>(path, { signal: ctrl.signal }).then(
      (data) => setState({ data, path }),
      (error: Error) => {
        if (!ctrl.signal.aborted) setState({ error, path });
      },
    );
    return () => ctrl.abort();
  }, [path, version]);

  const current = state.path === path;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: !!path && !current,
    reload: () => setVersion((v) => v + 1),
  };
}

/** The project the app is looking at. Loaded once by AppLayout. */
export const ProjectContext = createContext<Project | null>(null);

export function useProject(): Project | null {
  return useContext(ProjectContext);
}

/** Add a recommendation to the action plan, or remove the plan item made from it. */
export async function setRecommendationInPlan(
  projectId: number,
  rec: Recommendation,
  add: boolean,
) {
  if (add) {
    await api(`/projects/${projectId}/plan-items`, {
      method: 'POST',
      body: JSON.stringify({ recommendation_id: rec.id }),
    });
    return;
  }
  const items = await api<PlanItem[]>(`/projects/${projectId}/plan-items`);
  const item = items.find((i) => i.recommendation_id === rec.id);
  if (item) await api(`/plan-items/${item.id}`, { method: 'DELETE' });
}

import { useMemo } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { projectQueries } from '../api/queries';
import type { Project } from '../api/types';
import { linksFor, type Links } from './paths';

/** The project id in the URL (`/projects/:projectId/...`); NaN when it isn't a number. */
export function useProjectId(): number {
  const { projectId } = useParams();
  return projectId && /^\d+$/.test(projectId) ? Number(projectId) : NaN;
}

/**
 * The project the URL points at. AppLayout loads it before any screen renders, so inside a
 * screen this reads the cache and doesn't fetch. `null` only while it loads or when it failed.
 */
export function useProject(): Project | null {
  const projectId = useProjectId();
  const { data } = useQuery({
    ...projectQueries.detail(projectId),
    enabled: !Number.isNaN(projectId),
  });
  return data ?? null;
}

/** URL builders for the current project: `links.subcategory(id)`. */
export function useLinks(): Links {
  const projectId = useProjectId();
  return useMemo(() => linksFor(projectId), [projectId]);
}

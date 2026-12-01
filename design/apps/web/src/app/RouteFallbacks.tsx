import { Navigate, isRouteErrorResponse, useLocation, useRouteError } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Callout, PageHeader, Skeleton } from '@metamenu/ui';
import { projectQueries } from '../api/queries';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { paths } from './paths';
import { useLinks } from './project';

/** First paint, before the first screen's code has loaded: the app frame in grey. */
export function BootScreen() {
  return (
    <div className="box-border flex min-h-screen items-start gap-4 bg-canvas p-4">
      <div className="flex w-[var(--container-sidebar)] shrink-0 flex-col gap-4 px-1 py-2 max-md:hidden">
        <Skeleton shape="text" className="h-6 w-36" />
        <Skeleton className="h-14" />
        <Skeleton className="h-40" />
      </div>
      <main className="box-border flex min-w-0 flex-1 flex-col rounded-3xl border border-line bg-surface px-9 pt-8 pb-10 shadow-panel">
        <PageSkeleton label="Loading Metamenu" />
      </main>
    </div>
  );
}

/**
 * A route failed to render or its code failed to download. Inside a project this replaces only
 * the screen, so the sidebar keeps working.
 */
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Something went wrong.';
  // After a deploy, old code chunks are gone: a reload fetches the new ones.
  const chunkGone = /dynamically imported module|Importing a module script failed/i.test(message);
  return (
    <>
      <PageHeader title="Something went wrong" />
      <Callout
        tone="warning"
        title={chunkGone ? 'A newer version of the app is available' : "This screen couldn't load"}
        actions={
          <Button size="sm" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      >
        {chunkGone ? 'Reload the page to get it.' : message}
      </Callout>
    </>
  );
}

/** "/" and pre-project links (/categories/5): open them in the first project. */
export function ToFirstProject() {
  const { pathname, search, hash } = useLocation();
  const projects = useQuery(projectQueries.list());

  if (projects.error) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-10">
        <QueryError
          title="Couldn't load your projects"
          error={projects.error}
          onRetry={() => void projects.refetch()}
        />
      </main>
    );
  }
  if (!projects.data) return <BootScreen />;
  const first = projects.data[0];
  if (!first) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-10">
        <Callout tone="neutral" title="No projects yet">
          Seed one with python -m app.jobs.seed, then reload.
        </Callout>
      </main>
    );
  }
  const rest = pathname === '/' ? '' : pathname;
  return <Navigate to={`${paths.overview(first.id)}${rest}${search}${hash}`} replace />;
}

/** Unknown path inside a project: its overview. */
export function ToProjectOverview() {
  const links = useLinks();
  return <Navigate to={links.overview()} replace />;
}

import { useState } from 'react';
import { Link } from 'react-router';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  PathCrumbs,
  PathEditor,
  Pill,
  Truncate,
  cn,
} from '@metamenu/ui';
import type { Project, Recommendation } from '../../api/types';
import { useLinks } from '../../app/project';
import type { MatchReview } from './matches';

/** "Category structure": how deep each site's page sits, and the recommended breadcrumb. */
export function StructureCard({
  project,
  subcategoryId,
  review,
  structureRec,
  onPlanToggle,
}: {
  project: Project;
  subcategoryId: number;
  review: MatchReview;
  structureRec: Recommendation | undefined;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
}) {
  const links = useLinks();
  const { you, competitors } = review;

  // Your page and every live competitor match, by breadcrumb depth.
  const paths = [
    ...(you.page ? [{ name: project.client.name, parts: you.page.breadcrumb, you: true }] : []),
    ...competitors
      .filter((m) => m.page)
      .map((m) => ({ name: m.short, parts: m.page!.breadcrumb, you: false })),
  ];
  const competitorDepths = paths.filter((p) => !p.you && p.parts.length).map((p) => p.parts.length);
  const shallowest = competitorDepths.length ? Math.min(...competitorDepths) : null;
  const yourDepth = you.page?.breadcrumb.length || null;
  const deeper = yourDepth && shallowest ? yourDepth - shallowest : null;

  return (
    <Card aria-label="Category structure" padding="md" className="flex flex-col gap-[18px]">
      <CardHeader
        inset={false}
        size="md"
        title="Category structure"
        addon={
          deeper != null &&
          (deeper > 0 ? (
            <Pill tone="warning">
              {deeper} {deeper === 1 ? 'level' : 'levels'} deeper
            </Pill>
          ) : (
            <Pill tone="success">Not deeper than competitors</Pill>
          ))
        }
        actions={
          <Button asChild variant="text">
            <Link to={links.audit(subcategoryId)}>View crawled pages</Link>
          </Button>
        }
      />
      {paths.length ? (
        <div className="flex flex-col">
          {paths.map((s) => (
            <div
              key={s.name}
              className="grid grid-cols-[110px_minmax(0,1fr)_72px] items-center gap-4 border-t border-line-faint py-2.5"
            >
              <Truncate
                className={cn('text-small', s.you ? 'font-semibold text-ink' : 'text-ink-3')}
              >
                {s.name}
              </Truncate>
              {s.parts.length ? (
                <PathCrumbs parts={s.parts} nowrap />
              ) : (
                <span className="text-small text-muted">No breadcrumb on this page</span>
              )}
              <span
                className={cn(
                  'text-right text-small whitespace-nowrap tabular-nums',
                  s.you ? 'font-semibold' : 'text-ink-4',
                  s.you && deeper ? 'text-warning-fg' : s.you && 'text-ink',
                )}
              >
                {s.parts.length ? `${s.parts.length} levels` : '–'}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <span className="text-small text-muted">No pages to compare yet.</span>
      )}
      {deeper != null && deeper > 0 && (
        <Callout tone="neutral" title="Finding">
          Your page is {yourDepth} levels deep. The shallowest competitor page is {shallowest}{' '}
          levels deep.
        </Callout>
      )}
      {structureRec ? (
        <BreadcrumbRecommendation
          description={structureRec.title}
          path={[
            project.client.name,
            ...((structureRec.details.competitor_breadcrumb as string[] | undefined) ?? []).slice(
              1,
            ),
          ]}
          accepted={structureRec.in_plan}
          onAccept={(add) => onPlanToggle(structureRec, add)}
        />
      ) : (
        <Callout tone="neutral" title="No breadcrumb recommendation yet">
          Structure suggestions switch on once AI page-type labels (brand and hub pages) are loaded.
        </Callout>
      )}
    </Card>
  );
}

type CrumbState =
  | { status: 'open' }
  | { status: 'suggested'; path: string[] }
  | { status: 'editing'; draft: string[] };

/**
 * Recommended breadcrumb from a structure recommendation. Accepting adds it to the action plan.
 * A suggested alternative stays in the browser: there is no endpoint for human suggestions yet.
 */
function BreadcrumbRecommendation({
  description,
  path,
  accepted,
  onAccept,
}: {
  description: string;
  path: string[];
  accepted: boolean;
  onAccept: (add: boolean) => void;
}) {
  const [state, setState] = useState<CrumbState>({ status: 'open' });

  if (state.status === 'editing') {
    return (
      <Callout
        tone="brand"
        title="Suggest a different breadcrumb"
        actions={
          <>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                setState({
                  status: 'suggested',
                  path: state.draft.map((x) => x.trim()).filter(Boolean),
                })
              }
            >
              Save suggestion
            </Button>
            <Button size="sm" onClick={() => setState({ status: 'open' })}>
              Cancel
            </Button>
          </>
        }
      >
        <span>Edit, add or remove levels. The last level is this page.</span>
        <PathEditor
          value={state.draft}
          onChange={(draft) => setState({ status: 'editing', draft })}
        />
        <span className="text-label text-muted">
          Your suggestion goes to the Metamenu team for review before it reaches the action plan.
        </span>
      </Callout>
    );
  }

  if (state.status === 'suggested') {
    return (
      <Callout
        tone="brand"
        title="Your suggested breadcrumb"
        addon={<Pill tone="info">Suggested by you</Pill>}
        actions={
          <>
            <Button
              size="sm"
              onClick={() => setState({ status: 'editing', draft: [...state.path] })}
            >
              Edit suggestion
            </Button>
            <Button variant="text" onClick={() => setState({ status: 'open' })}>
              Undo
            </Button>
          </>
        }
      >
        <span>
          Sent to the Metamenu team for review. It replaces our recommendation once confirmed.
        </span>
        <PathCrumbs variant="onTint" parts={state.path} />
      </Callout>
    );
  }

  if (accepted) {
    return (
      <Callout
        tone="brand"
        title="Recommended breadcrumb"
        addon={<Pill tone="success">Accepted</Pill>}
        actions={
          <Button variant="text" onClick={() => onAccept(false)}>
            Undo
          </Button>
        }
      >
        <span>
          Accepted. This move is now in your action plan, with a redirect from the old URL.
        </span>
        <PathCrumbs variant="onTint" parts={path} />
      </Callout>
    );
  }

  return (
    <Callout
      tone="brand"
      title="Recommended breadcrumb"
      actions={
        <>
          <Button variant="primary" size="sm" onClick={() => onAccept(true)}>
            Accept recommendation
          </Button>
          <Button size="sm" onClick={() => setState({ status: 'editing', draft: [...path] })}>
            Suggest a different breadcrumb
          </Button>
        </>
      }
    >
      <span>{description}</span>
      <PathCrumbs variant="onTint" parts={path} />
    </Callout>
  );
}

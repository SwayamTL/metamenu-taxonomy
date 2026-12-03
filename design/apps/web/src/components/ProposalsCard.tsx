import { Link } from 'react-router';
import {
  Button,
  Card,
  CardHeader,
  InfoTip,
  PlanToggleButton,
  ProposalCard,
  formatNumber,
} from '@metamenu/ui';
import { useProposalActions } from '../api/mutations';
import type { Project, Proposal } from '../api/types';
import { usePrefetchProps } from '../app/prefetch';
import { useLinks } from '../app/project';
import { proposalView } from '../domain/proposals';

/**
 * "Proposed subcategories": product types the taxonomy lacks that a competitor has pages for, filed under this
 * node. Add to plan accepts one (a new-page item in the action plan); Dismiss takes it out of the tree (Undo in
 * the toast); dismissed ones are listed at the bottom with Restore. Renders nothing when there are none.
 */
export function ProposalsCard({
  project,
  proposals,
  dismissed = [],
}: {
  project: Project;
  /** Open proposals (proposed or accepted). */
  proposals: Proposal[];
  /** Dismissed ones: listed at the bottom with Restore. */
  dismissed?: Proposal[];
}) {
  const links = useLinks();
  const prefetchProps = usePrefetchProps();
  const actions = useProposalActions(project.id);
  if (proposals.length === 0 && dismissed.length === 0) return null;
  const client = project.client.name;
  return (
    <Card aria-label="Proposed subcategories">
      <CardHeader
        title="Proposed subcategories"
        count={proposals.length}
        addon={
          <InfoTip
            content={`Product types the taxonomy doesn't have yet that a competitor has pages for. They show in the category tree with a dashed ring, as content gaps.`}
          />
        }
        description={`Not on ${client}'s site yet. Add one to the action plan to create the page, or dismiss it.`}
      />
      {proposals.length === 0 && (
        <p className="m-0 px-6 pb-6 text-small text-muted">Every proposal here was dismissed.</p>
      )}
      <ul className="m-0 grid list-none grid-cols-2 gap-3 px-6 pb-6 max-lg:grid-cols-1">
        {proposals.map((p) => {
          const v = proposalView(project, p);
          const pending = actions.isPending(p);
          return (
            <li key={p.id} className="min-w-0">
              <ProposalCard
                name={p.name}
                nameLink={
                  <Link
                    to={links.subcategory(p.id)}
                    className="text-ink hover:text-ink-3"
                    {...prefetchProps('subcategory', p.id)}
                  >
                    {p.name}
                  </Link>
                }
                url={v.url}
                need={v.need}
                volume={formatNumber(v.traffic)}
                volumeLabel={v.trafficLabel}
                competitors={v.haveAPage}
                action={
                  <>
                    {!v.accepted && (
                      <Button
                        variant="text"
                        size="sm"
                        className="text-ink-4 hover:text-ink"
                        disabled={pending}
                        onClick={() => actions.dismiss(p)}
                        aria-label={`Dismiss ${p.name}`}
                      >
                        Dismiss
                      </Button>
                    )}
                    <PlanToggleButton
                      added={v.accepted}
                      itemName={p.name}
                      aria-busy={pending || undefined}
                      onToggle={(add) => actions.toggle(p, add)}
                    />
                  </>
                }
              />
            </li>
          );
        })}
      </ul>
      {dismissed.length > 0 && (
        <div
          role="group"
          aria-label="Dismissed proposals"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-faint px-6 py-4 text-small text-ink-4"
        >
          <span>Dismissed:</span>
          {dismissed.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-2">
              <span className="text-ink-3">{p.name}</span>
              <Button
                variant="text"
                size="sm"
                disabled={actions.isPending(p)}
                onClick={() => actions.restore(p)}
                aria-label={`Restore ${p.name}`}
              >
                Restore
              </Button>
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

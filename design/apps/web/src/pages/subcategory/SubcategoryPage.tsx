import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Download } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Breadcrumb,
  BreadcrumbItem,
  Button,
  Callout,
  EmptyState,
  PageHeader,
  PlanToggleButton,
  RankingStatusPill,
  StatTile,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
  formatNumber,
} from '@metamenu/ui';
import { isNotFound } from '../../api/client';
import { usePlanToggle, useProposalActions } from '../../api/mutations';
import { projectQueries } from '../../api/queries';
import type {
  Project,
  Proposal,
  Recommendation,
  SubcategoryDetail,
  SubcategoryNode,
} from '../../api/types';
import { useLinks, useProject, useProjectId } from '../../app/project';
import { PageSkeleton } from '../../components/PageSkeleton';
import { QueryError } from '../../components/QueryError';
import {
  compareRow,
  gapNote,
  projectSites,
  topCompetitor,
  type ProjectSite,
} from '../../domain/compare';
import { newPageRecOf, planEvidence } from '../../domain/plan';
import { NodePlanButton } from '../../components/NodePlanButton';
import { proposalView } from '../../domain/proposals';
import { enumParam, useUrlState } from '../../lib/urlState';
import { AuditTab } from './AuditTab';
import { PageLevelCard } from './PageLevelCard';
import { PageMatchCard } from './PageMatchCard';
import { StructureCard } from './StructureCard';
import { useMatchReview } from './matches';

const tabs = ['overview', 'audit'] as const;
type Tab = (typeof tabs)[number];
const tabParam = enumParam(tabs);

// ------------------------------------------------------------------ data loading

export function SubcategoryPage() {
  const { subcategoryId = '' } = useParams();
  const projectId = useProjectId();
  const project = useProject();
  const id = /^\d+$/.test(subcategoryId) ? Number(subcategoryId) : null;

  // Moving to another subcategory keeps the current one on screen (dimmed) until the new one
  // arrives, instead of flashing an empty page.
  const detail = useQuery({
    ...projectQueries.subcategory(projectId, id ?? 0),
    enabled: id !== null,
    placeholderData: keepPreviousData,
  });
  // Shared with the sidebar and Categories: the breadcrumb comes from the cache.
  const tree = useQuery(projectQueries.tree(projectId));
  // One project-wide list, shared with Categories.
  const recs = useQuery(projectQueries.recommendations(projectId));
  // Only a proposed node (placement "added") needs its proposal: accept / dismiss.
  const proposals = useQuery({
    ...projectQueries.proposals(projectId),
    enabled: detail.data?.placement === 'added',
  });
  const plan = usePlanToggle(projectId);

  if (id === null || (detail.error && isNotFound(detail.error))) {
    return (
      <>
        <PageHeader size="md" title="Subcategory not found" />
        <Callout tone="warning" title="Couldn't load this subcategory">
          {`"${subcategoryId}" isn't a subcategory in this project. Pick one from the category tree.`}
        </Callout>
      </>
    );
  }
  if (detail.error) {
    return (
      <>
        <PageHeader size="md" title="Subcategory" />
        <QueryError
          title="Couldn't load this subcategory"
          error={detail.error}
          onRetry={() => void detail.refetch()}
        />
      </>
    );
  }
  if (!project || !detail.data) {
    return <PageSkeleton label="Loading the subcategory" tiles={5} />;
  }

  const switching = detail.isPlaceholderData;
  return (
    <div
      aria-busy={switching || undefined}
      className={cn(
        'flex flex-col gap-7 transition-opacity',
        switching && 'pointer-events-none opacity-60',
      )}
    >
      <SubcategoryView
        // A new subcategory starts with fresh match decisions.
        key={detail.data.id}
        project={project}
        detail={detail.data}
        tree={tree.data}
        recommendations={recs.data ?? []}
        proposal={proposals.data?.find((p) => p.id === detail.data.id)}
        onPlanToggle={plan.toggle}
      />
    </div>
  );
}

// ------------------------------------------------------------------ page

function SubcategoryView({
  project,
  detail,
  tree,
  recommendations,
  proposal,
  onPlanToggle,
}: {
  project: Project;
  detail: SubcategoryDetail;
  tree: SubcategoryNode[] | undefined;
  recommendations: Recommendation[];
  /** Set when this node is a proposed subcategory (placement "added"). */
  proposal: Proposal | undefined;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
}) {
  const links = useLinks();
  const [tab, setTab] = useUrlState<Tab>('tab', 'overview', tabParam);
  const sites = useMemo(() => projectSites(project), [project]);
  const review = useMatchReview(project, detail);

  // What the action plan can take from this subcategory itself.
  const own = recommendations.filter((r) => r.subcategory.id === detail.id);
  const headRec = newPageRecOf(recommendations, detail.id);
  // Each site's totals for the node (all its pages, everything under it): the tiles, the status pill and
  // the Category table's row all use these. The tree is usually cached; until it loads, sum the detail's pages.
  const totals = useMemo(() => nodeTotals(detail, tree, sites), [detail, tree, sites]);
  // For the header's own plan item, as in the tiles.
  const headEvidence = planEvidence(
    compareRow(totals.map((t) => t.traffic)),
    sites.map((s) => s.site.name),
  );
  const proposalActions = useProposalActions(project.id);
  const navigate = useNavigate();
  const structureRec = own.find((r) => r.rec_type === 'structure');

  const ancestors = useMemo(() => {
    if (!tree)
      return detail.parent
        ? [{ id: detail.parent.id, display_name: detail.parent.display_name ?? detail.parent.name }]
        : [];
    const byId = new Map(tree.map((n) => [n.id, n]));
    const out: Array<{ id: number; display_name: string }> = [];
    for (
      let p = byId.get(detail.id)?.parent_id ?? null;
      p != null;
      p = byId.get(p)?.parent_id ?? null
    ) {
      const n = byId.get(p);
      if (n) out.unshift({ id: n.id, display_name: n.display_name });
    }
    return out;
  }, [tree, detail]);

  // No page on any site and no keywords: nothing to compare, so say so instead of zeros.
  const hasData = detail.pages.length > 0 || detail.keywords.keywords > 0;

  return (
    <>
      <PageHeader
        size="md"
        eyebrow={
          ancestors.length > 0 && (
            <Breadcrumb>
              {ancestors.map((a) => (
                <BreadcrumbItem key={a.id} asChild>
                  <Link to={links.category(a.id)}>{a.display_name}</Link>
                </BreadcrumbItem>
              ))}
            </Breadcrumb>
          )
        }
        title={detail.display_name}
        badge={detail.status && <RankingStatusPill status={detail.status} size="lg" />}
        actions={
          <>
            <Button>
              <Download size={16} aria-hidden />
              Export
            </Button>
            {proposal ? (
              // A proposal is accepted through its own endpoint: it works even before the next rules run
              // gives it a recommendation (e.g. right after a restore).
              <PlanToggleButton
                size="md"
                variant="primary"
                withIcon
                added={proposal.state === 'accepted'}
                aria-busy={proposalActions.isPending(proposal) || undefined}
                onToggle={(add) => proposalActions.toggle(proposal, add)}
                addLabel="Add to action plan"
                addedLabel="In action plan"
              />
            ) : (
              <NodePlanButton
                node={{
                  id: detail.id,
                  name: detail.display_name,
                  clientHasPage: detail.pages.some((p) => p.role === 'client' && p.is_primary),
                  evidence: headEvidence,
                }}
                rec={headRec}
                size="md"
                variant="primary"
                withIcon
                addLabel="Add to action plan"
                addedLabel="In action plan"
              />
            )}
          </>
        }
      />

      {!hasData ? (
        <EmptyState
          title={`No data for ${detail.display_name} yet`}
          aria-label="No data for this subcategory"
        >
          No site has a page labelled with this subcategory and it has no keywords yet, so we show
          nothing rather than estimates. Pages and opportunities appear here once the data is
          collected.
        </EmptyState>
      ) : (
        <>
          {proposal ? (
            <ProposalCallout
              project={project}
              proposal={proposal}
              pending={proposalActions.isPending(proposal)}
              onDismiss={() => {
                // It leaves the tree: go to the category it was proposed under first, so this page
                // (about to stop existing) isn't refetched, then dismiss.
                void Promise.resolve(navigate(links.category(proposal.parent.id))).then(() =>
                  proposalActions.dismiss(proposal),
                );
              }}
            />
          ) : (
            headRec && (
              <Callout tone="brand" title={headRec.title}>
                {headRec.evidence}
              </Callout>
            )
          )}

          <Metrics sites={sites} totals={totals} />

          <PageLevelCard
            projectId={project.id}
            subcategoryId={detail.id}
            subcategoryName={detail.display_name}
            sites={sites}
            recommendations={recommendations}
          />

          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex flex-col gap-7">
            <TabsList aria-label="Subcategory sections">
              <TabsTrigger value="overview">Overview and structure</TabsTrigger>
              <TabsTrigger value="audit">Page audit and schema</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="flex flex-col gap-6">
              <PageMatchCard review={review} />
              <StructureCard
                project={project}
                subcategoryId={detail.id}
                review={review}
                structureRec={structureRec}
                onPlanToggle={onPlanToggle}
              />
            </TabsContent>
            <TabsContent value="audit" className="flex flex-col gap-6">
              <AuditTab subcategoryId={detail.id} sites={sites} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </>
  );
}

interface SiteTotals {
  pages: number;
  ranking_pages: number;
  traffic: number;
  ranking_keywords: number;
}

/** Each project site's totals for the node, in project order: the tree's rolled-up coverage. */
function nodeTotals(
  detail: SubcategoryDetail,
  tree: SubcategoryNode[] | undefined,
  sites: ProjectSite[],
): SiteTotals[] {
  const node = tree?.find((n) => n.id === detail.id);
  return sites.map((s) => {
    const c = node?.coverage.find((x) => x.site_id === s.site.id);
    if (c) return c;
    if (node) return { pages: 0, ranking_pages: 0, traffic: 0, ranking_keywords: 0 };
    // Tree not loaded yet: the same figures from the detail's primary labels.
    const own = detail.pages.filter((p) => p.site_id === s.site.id && p.is_primary);
    return {
      pages: own.length,
      ranking_pages: own.filter((p) => (p.traffic ?? 0) > 0).length,
      traffic: own.reduce((sum, p) => sum + (p.traffic ?? 0), 0),
      ranking_keywords: own.reduce((sum, p) => sum + (p.ranking_keywords ?? 0), 0),
    };
  });
}

/**
 * The five tiles: your traffic, the leading competitor's, the gap, and both sites' ranking keywords. All are
 * totals over every page labelled with the node or anything under it, the figures the status pill is judged
 * on and the Category table shows. Each site's main page is in the page-level table below.
 */
function Metrics({ sites, totals }: { sites: ProjectSite[]; totals: SiteTotals[] }) {
  const traffic = totals.map((t) => t.traffic);
  const cmp = compareRow(traffic);
  // The competitor to show: the leader, or the best competitor when you lead (the first one when
  // no competitor has traffic).
  const topIndex = topCompetitor(traffic) ?? 1;
  const top = sites[topIndex];
  const you = totals[0]!;
  const them = totals[topIndex] ?? { pages: 0, ranking_pages: 0, traffic: 0, ranking_keywords: 0 };
  const name = top?.site.name ?? 'Competitor';
  const pagesNote = (t: SiteTotals) =>
    t.pages === 0
      ? 'no page yet'
      : `visits a month · ${formatNumber(t.ranking_pages)} ranking ${t.ranking_pages === 1 ? 'page' : 'pages'}`;

  const kpis = [
    {
      label: 'Your traffic',
      value: formatNumber(you.traffic),
      sub: pagesNote(you),
      info: 'Estimated monthly organic visits to all your pages here, filter pages and subcategories included',
    },
    {
      label: `${name} traffic`,
      value: formatNumber(them.traffic),
      sub: pagesNote(them),
      info: `Estimated monthly organic visits to all of ${name}'s pages here`,
    },
    {
      label: 'Traffic gap',
      value: formatNumber(cmp.gap ?? 0),
      sub: gapNote(cmp, sites),
      info: "The leading site's traffic minus yours. Zero when you lead.",
    },
    {
      label: 'Your keywords',
      value: formatNumber(you.ranking_keywords),
      sub: you.pages ? 'ranking in the top 100' : 'no page yet',
      info: 'Google keywords your pages here rank for in the top 100, added up page by page',
    },
    {
      label: `${name} keywords`,
      value: formatNumber(them.ranking_keywords),
      sub: them.pages ? 'ranking in the top 100' : 'no page yet',
      info: `Google keywords ${name}'s pages here rank for in the top 100, added up page by page`,
    },
  ];

  return (
    <section aria-label="Subcategory metrics" className="grid grid-cols-5 gap-3 max-lg:grid-cols-2">
      {kpis.map((k) => (
        <StatTile key={k.label} size="sm" {...k} />
      ))}
    </section>
  );
}

/** A proposed subcategory: why we propose it, and Dismiss while it isn't in the action plan. */
function ProposalCallout({
  project,
  proposal,
  pending,
  onDismiss,
}: {
  project: Project;
  proposal: Proposal;
  pending: boolean;
  onDismiss: () => void;
}) {
  const v = proposalView(project, proposal);
  return (
    <Callout
      tone="brand"
      title={`Proposed subcategory: not on ${project.client.name}'s site yet`}
      actions={
        proposal.state !== 'accepted' && (
          <Button size="sm" disabled={pending} onClick={onDismiss}>
            Dismiss proposal
          </Button>
        )
      }
    >
      {v.need} It isn't a type in the taxonomy, so we added it under{' '}
      {proposal.parent.display_name ?? proposal.parent.name}
      {proposal.state === 'accepted'
        ? '. It is in the action plan.'
        : '. Add it to the action plan to create the page, or dismiss it.'}
    </Callout>
  );
}

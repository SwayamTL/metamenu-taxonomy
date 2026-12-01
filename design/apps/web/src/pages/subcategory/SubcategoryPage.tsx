import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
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
  SourceFooter,
  StatTile,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
  formatNumber,
} from '@metamenu/ui';
import { isNotFound } from '../../api/client';
import { usePlanToggle } from '../../api/mutations';
import { projectQueries } from '../../api/queries';
import type { Project, Recommendation, SubcategoryDetail, SubcategoryNode } from '../../api/types';
import { useLinks, useProject, useProjectId } from '../../app/project';
import { PageSkeleton } from '../../components/PageSkeleton';
import { QueryError } from '../../components/QueryError';
import { compareRow, gapNote, projectSites } from '../../domain/compare';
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
        isPlanPending={plan.isPending}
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
  isPlanPending,
  onPlanToggle,
}: {
  project: Project;
  detail: SubcategoryDetail;
  tree: SubcategoryNode[] | undefined;
  recommendations: Recommendation[];
  isPlanPending: (rec: Recommendation) => boolean;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
}) {
  const links = useLinks();
  const [tab, setTab] = useUrlState<Tab>('tab', 'overview', tabParam);
  const sites = useMemo(() => projectSites(project), [project]);
  const review = useMatchReview(project, detail);

  // What the action plan can take from this subcategory itself.
  const own = recommendations.filter((r) => r.subcategory.id === detail.id);
  const headRec = own.find((r) => r.rec_type === 'content_gap');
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
            {headRec && (
              <PlanToggleButton
                size="md"
                variant="primary"
                withIcon
                added={headRec.in_plan}
                aria-busy={isPlanPending(headRec) || undefined}
                onToggle={(add) => onPlanToggle(headRec, add)}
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
          {headRec && (
            <Callout tone="brand" title={headRec.title}>
              {headRec.evidence}
            </Callout>
          )}

          <Metrics project={project} detail={detail} review={review} />

          <PageLevelCard
            projectId={project.id}
            subcategoryId={detail.id}
            subcategoryName={detail.display_name}
            sites={sites}
            recommendations={recommendations}
            isPlanPending={isPlanPending}
            onPlanToggle={onPlanToggle}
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
                review={review}
                structureRec={structureRec}
                onPlanToggle={onPlanToggle}
              />
            </TabsContent>
            <TabsContent value="audit" className="flex flex-col gap-6">
              <AuditTab />
            </TabsContent>
          </Tabs>
        </>
      )}

      <SourceFooter>
        Traffic and rankings: DataForSEO. Pages are matched to subcategories by our page mapping.
      </SourceFooter>
    </>
  );
}

/** The five tiles: your traffic, the leading competitor's, the gap, and both average positions. */
function Metrics({
  project,
  detail,
  review,
}: {
  project: Project;
  detail: SubcategoryDetail;
  review: ReturnType<typeof useMatchReview>;
}) {
  const sites = projectSites(project);
  const { you, competitors } = review;
  const yourTraffic = you.page?.traffic ?? 0;
  const traffic = [yourTraffic, ...competitors.map((m) => m.page?.traffic ?? 0)];
  const cmp = compareRow(traffic);
  // The competitor to show: the leader, or the best competitor when you lead.
  const topIndex = traffic
    .slice(1)
    .reduce((best, v, i) => (v > (traffic[best + 1] ?? -1) ? i : best), 0);
  const top = competitors[topIndex];

  const positionsOf = (siteId: number | undefined) =>
    detail.positions.find((p) => p.site_id === siteId);
  const yourPos = positionsOf(project.client.id);
  const topPos = positionsOf(top?.siteId);
  const kwTotal = detail.keywords.keywords;
  const across = (ranked = 0) => `top 50 for ${ranked} of ${kwTotal} keywords`;
  const avg = (v: number | null | undefined) => (v == null ? 'Not ranking' : v.toFixed(1));

  const kpis = [
    {
      label: 'Your traffic',
      value: formatNumber(yourTraffic),
      sub: you.page ? 'visits a month' : 'no page yet',
      info: `Monthly organic visits to your ${detail.display_name} page (DataForSEO estimate)`,
    },
    {
      label: `${top?.short ?? 'Competitor'} traffic`,
      value: formatNumber(top?.page?.traffic ?? 0),
      sub: 'visits a month',
      info: 'Monthly organic visits to the strongest matched competitor page',
    },
    {
      label: 'Traffic gap',
      value: formatNumber(cmp.gap ?? 0),
      sub: gapNote(cmp, sites),
      info: 'Traffic of the leading competitor page minus yours. Zero when you lead.',
    },
    {
      label: 'Your avg. position',
      value: avg(yourPos?.avg_position),
      sub: across(yourPos?.keywords_ranked),
      info: 'Your average Google position over this subcategory’s keywords, counting only the ones where you are in the top 50. It is the best-ranking URL on your site, which may not be the category page.',
    },
    {
      label: `${top?.short ?? 'Competitor'} avg. position`,
      value: avg(topPos?.avg_position),
      sub: across(topPos?.keywords_ranked),
      info: 'That competitor’s average Google position over the same keywords (its best-ranking URL)',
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

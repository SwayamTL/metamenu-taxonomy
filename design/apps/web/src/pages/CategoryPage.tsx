import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  AvatarStack,
  BarTrack,
  Breadcrumb,
  BreadcrumbItem,
  BucketCard,
  Button,
  Callout,
  Card,
  CardHeader,
  CellStack,
  ComparisonBars,
  InfoTip,
  PageHeader,
  Pill,
  PlanToggleButton,
  RankingStatusPill,
  SegmentedControl,
  SourceFooter,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeaderCell,
  TableRow,
  Well,
  cn,
  formatCompact,
  formatNumber,
  formatSigned,
  rankingStatusMeta,
  type RankingStatus,
} from '@metamenu/ui';
import { usePlanToggle } from '../api/mutations';
import { projectQueries } from '../api/queries';
import type { Project, Recommendation, Site, SubcategoryNode } from '../api/types';
import { useLinks, useProject, useProjectId } from '../app/project';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { enumParam, useUrlState } from '../lib/urlState';

type Filter = RankingStatus | 'all';

const statusOrder: RankingStatus[] = ['performing', 'potential', 'not-ranking', 'gap'];
const filterParam = enumParam<Filter>(['all', ...statusOrder]);

const bucketInfo: Record<RankingStatus, string> = {
  performing: 'You have a page and your best keyword ranks in the top 10 on Google',
  potential: 'You have a page and your best keyword ranks in positions 11 to 50',
  'not-ranking': 'You have a page but none of its keywords ranks in the top 50',
  gap: 'You have no page, and a competitor has one or ranks for its keywords',
};

/** Big numbers compact (55.7M), small ones exact (8,445). */
const formatValue = (v: number) => (Math.abs(v) >= 100_000 ? formatCompact(v) : formatNumber(v));

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** A node's numbers for one site (zeros when the site has nothing). */
const coverageOf = (n: SubcategoryNode, siteId: number) =>
  n.coverage.find((c) => c.site_id === siteId) ?? { pages: 0, traffic: 0 };

/** The competitor with the most traffic in a node, or the first competitor when nobody has any. */
function topCompetitor(n: SubcategoryNode, competitors: Site[]) {
  return competitors
    .map((site) => ({ site, ...coverageOf(n, site.id) }))
    .reduce<{ site: Site; pages: number; traffic: number } | null>(
      (best, c) => (!best || c.traffic > best.traffic ? c : best),
      null,
    );
}

const shortPath = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';

// ------------------------------------------------------------------ data loading

export function CategoryPage() {
  const { categoryId } = useParams();
  const projectId = useProjectId();
  const project = useProject();
  // Both are shared with other screens (the sidebar uses the tree), so usually already cached.
  const tree = useQuery(projectQueries.tree(projectId));
  const recs = useQuery(projectQueries.recommendations(projectId));
  const plan = usePlanToggle(projectId);

  const id = categoryId ?? (project ? String(project.root_subcategory.id) : undefined);
  const node = tree.data?.find((n) => String(n.id) === id);

  if (tree.error) {
    return (
      <>
        <PageHeader title="Categories" />
        <QueryError
          title="Couldn't load the categories"
          error={tree.error}
          onRetry={() => void tree.refetch()}
        />
      </>
    );
  }
  if (tree.data && project && !node) {
    return (
      <>
        <PageHeader title="Category not found" />
        <Callout tone="warning" title="Couldn't load this category">
          {`"${categoryId}" isn't a category in this project. Pick one from the category tree.`}
        </Callout>
      </>
    );
  }
  if (!project || !tree.data || !node) return <PageSkeleton label="Loading the category" />;

  return (
    <>
      <CategoryView
        project={project}
        tree={tree.data}
        node={node}
        recommendations={recs.data ?? []}
        isPlanPending={plan.isPending}
        onPlanToggle={plan.toggle}
      />
      {recs.error && (
        <QueryError
          title="Couldn't load the recommendations"
          error={recs.error}
          onRetry={() => void recs.refetch()}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ page

function CategoryView({
  project,
  tree,
  node,
  recommendations,
  isPlanPending,
  onPlanToggle,
}: {
  project: Project;
  tree: SubcategoryNode[];
  node: SubcategoryNode;
  recommendations: Recommendation[];
  isPlanPending: (rec: Recommendation) => boolean;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
}) {
  const links = useLinks();
  const [filter, setFilter] = useUrlState<Filter>('status', 'all', filterParam);

  const byId = new Map(tree.map((n) => [n.id, n]));
  const ancestors: SubcategoryNode[] = [];
  for (let p = node.parent_id; p != null; p = byId.get(p)?.parent_id ?? null) {
    const parent = byId.get(p);
    if (parent) ancestors.unshift(parent);
  }

  const sites = [project.client, ...project.competitors];
  const you = coverageOf(node, project.client.id);
  const top = topCompetitor(node, project.competitors);
  const headGap = you.traffic - (top?.traffic ?? 0);

  // Rows are the node's direct children, each rolled up over its own subtree.
  const children = tree
    .filter((n) => n.parent_id === node.id)
    .map((n) => {
      const mine = coverageOf(n, project.client.id);
      const best = topCompetitor(n, project.competitors);
      return {
        node: n,
        you: mine,
        top: best,
        gap: mine.traffic - (best?.traffic ?? 0),
        rec: recommendations.find((r) => r.rec_type === 'content_gap' && r.subcategory.id === n.id),
      };
    })
    .sort(
      (a, b) =>
        statusRank(a.node.status) - statusRank(b.node.status) ||
        b.node.keywords.search_volume - a.node.keywords.search_volume,
    );
  const rows = filter === 'all' ? children : children.filter((r) => r.node.status === filter);
  const maxGap = Math.max(1, ...children.map((r) => Math.abs(r.gap)));

  const buckets = statusOrder.map((status) => {
    const inBucket = children.filter((r) => r.node.status === status);
    return {
      status,
      count: inBucket.length,
      traffic: inBucket.reduce((sum, r) => sum + (r.top?.traffic ?? 0), 0),
    };
  });

  const comparison = (
    value: (pages: number, traffic: number) => number,
    show: (v: number) => string,
  ) =>
    sites.map((s) => {
      const c = coverageOf(node, s.id);
      const v = value(c.pages, c.traffic);
      return { label: s.name, value: v, display: show(v), highlight: s.id === project.client.id };
    });

  return (
    <>
      <PageHeader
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
        title={node.display_name}
        badge={
          node.level > 0 && node.status && <RankingStatusPill status={node.status} size="lg" />
        }
        actions={
          <>
            <Button asChild>
              <Link to={links.competitors()}>
                <AvatarStack initials={project.competitors.map((c) => initials(c.name))} />
                {project.competitors.length}{' '}
                {project.competitors.length === 1 ? 'competitor' : 'competitors'}
              </Link>
            </Button>
            <Button variant="primary">
              <Download size={16} aria-hidden />
              Export
            </Button>
          </>
        }
      />

      <Card aria-label="Category comparison" padding="lg" className="flex flex-col gap-7">
        <div className="flex flex-col gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-body text-ink-3">
            Traffic gap to {top?.site.name ?? 'competitors'}
            <InfoTip
              content={`Monthly organic traffic to your ${node.display_name} pages minus ${top?.site.name ?? 'the top competitor'}'s (pages labelled with this category or one under it)`}
            />
          </span>
          <span className="flex items-baseline gap-2.5">
            <span className="text-display-sm font-medium tracking-metric tabular-nums">
              {headGap === 0 ? '0' : `${headGap > 0 ? '+' : '−'}${formatValue(Math.abs(headGap))}`}
            </span>
            <span className="text-body text-muted">visits a month</span>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-x-9 gap-y-7 max-lg:grid-cols-1">
          <ComparisonBars
            title="Organic traffic"
            info="Monthly organic visits to the site's pages in this category (DataForSEO estimate)"
            rows={comparison((_, t) => t, formatValue)}
          />
          <ComparisonBars
            title="Category pages"
            info="The site's pages that the AI mapper labelled with this category or one under it"
            rows={comparison((p) => p, formatNumber)}
          />
          <ComparisonBars
            title="Traffic per page"
            info="Monthly organic traffic divided by category pages"
            rows={comparison(
              (p, t) => (p ? t / p : 0),
              (v) => formatNumber(Math.round(v)),
            )}
          />
        </div>
      </Card>

      <Well aria-label="Subcategory buckets" columns={4}>
        {buckets.map((b) => (
          <BucketCard
            key={b.status}
            status={b.status}
            count={b.count}
            traffic={formatValue(b.traffic)}
            info={bucketInfo[b.status]}
            selected={filter === b.status}
            onSelect={() => setFilter(filter === b.status ? 'all' : b.status)}
          />
        ))}
      </Well>

      <Callout tone="neutral" title="No traffic trend yet">
        Page traffic is a single snapshot per page, so there is no monthly history per category. The
        site-wide trend is on the Overview.
      </Callout>

      <Card aria-label="Subcategories">
        <CardHeader
          title="Subcategories"
          count={children.length}
          actions={
            <SegmentedControl
              aria-label="Filter by status"
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                ...statusOrder.map((s) => ({ value: s, label: rankingStatusMeta[s].label })),
              ]}
            />
          }
        />
        <Table minWidth={1052}>
          <colgroup>
            <col className="w-[26%]" />
            <col className="w-[15%]" />
            <col />
            <col />
            <col />
            <col className="w-[80px]" />
            <col className="w-[110px]" />
          </colgroup>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Subcategory</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell
                align="right"
                info="Monthly Google searches across this subcategory's keywords. This is demand, not traffic."
              >
                Search vol.
              </TableHeaderCell>
              <TableHeaderCell
                align="right"
                info="Your monthly organic traffic, with the top competitor's below it"
              >
                Traffic
              </TableHeaderCell>
              <TableHeaderCell align="right" info="Your traffic minus the top competitor's">
                Traffic gap
              </TableHeaderCell>
              <TableHeaderCell align="right" info="Your pages / the top competitor's pages">
                Pages
              </TableHeaderCell>
              <TableHeaderCell align="right" srOnly>
                Action plan
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(({ node: n, you: mine, top: best, gap, rec }) => (
              <TableRow key={n.id}>
                <TableCell>
                  <CellStack
                    primary={
                      <Link
                        to={links.subcategory(n.id)}
                        className="block truncate text-ink"
                        title={n.display_name}
                      >
                        {n.display_name}
                      </Link>
                    }
                    secondary={
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-mono" title={n.url ?? undefined}>
                          {n.url ? shortPath(n.url) : `Not on ${project.client.name}'s site`}
                        </span>
                        {n.child_count > 0 && (
                          <Link
                            to={links.category(n.id)}
                            className="shrink-0 font-sans whitespace-nowrap"
                          >
                            {n.child_count} {n.child_count === 1 ? 'subcategory' : 'subcategories'}
                          </Link>
                        )}
                      </span>
                    }
                  />
                </TableCell>
                <TableCell>
                  {n.status ? <RankingStatusPill status={n.status} /> : <Pill>No data</Pill>}
                </TableCell>
                <TableCell align="right" className="text-ink-3">
                  {n.keywords.keywords ? formatNumber(n.keywords.search_volume) : '–'}
                </TableCell>
                <TableCell align="right">
                  <CellStack
                    primary={formatNumber(mine.traffic)}
                    secondary={best ? `${best.site.name} ${formatNumber(best.traffic)}` : undefined}
                  />
                </TableCell>
                <TableCell align="right">
                  <span
                    className={cn('block', gap >= 0 ? 'font-medium text-success-fg' : 'text-ink')}
                  >
                    {formatSigned(gap)}
                  </span>
                  <BarTrack
                    value={gap}
                    max={maxGap}
                    size="sm"
                    align="end"
                    tone={gap >= 0 ? 'brand' : 'muted'}
                    className="mt-2"
                  />
                </TableCell>
                <TableCell align="right" className="text-ink-3">
                  {mine.pages} / {best?.pages ?? 0}
                </TableCell>
                <TableCell align="right">
                  {rec && (
                    <PlanToggleButton
                      added={rec.in_plan}
                      aria-busy={isPlanPending(rec) || undefined}
                      addLabel="+ Add"
                      itemName={n.display_name}
                      onToggle={(add) => onPlanToggle(rec, add)}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TableFooter>
          <span className="text-muted tabular-nums">
            {rows.length} of {children.length}
          </span>
        </TableFooter>
      </Card>

      <SourceFooter>
        Traffic, search volume and rankings: DataForSEO. Each row covers the subcategory and
        everything under it.
      </SourceFooter>
    </>
  );
}

const statusRank = (s: RankingStatus | null) => (s ? statusOrder.indexOf(s) : statusOrder.length);

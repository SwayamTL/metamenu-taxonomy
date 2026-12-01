import { useMemo } from 'react';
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
  EmptyState,
  InfoTip,
  PageHeader,
  Pill,
  PlanToggleButton,
  RankingStatusPill,
  SegmentedControl,
  SiteName,
  SiteValueCell,
  SortableHeaderCell,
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
  rankingStatusMeta,
  type RankingStatus,
} from '@metamenu/ui';
import { usePlanToggle } from '../api/mutations';
import { usePrefetchSubcategory } from '../api/prefetch';
import { projectQueries } from '../api/queries';
import type { Project, Recommendation, SubcategoryNode } from '../api/types';
import { useLinks, useProject, useProjectId } from '../app/project';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { compareRow, gapNote, projectSites, type ProjectSite } from '../domain/compare';
import { enumParam, useUrlState } from '../lib/urlState';

type Filter = RankingStatus | 'all';
type GapSort = 'none' | 'gap-desc' | 'gap-asc';

const statusOrder: RankingStatus[] = ['performing', 'potential', 'not-ranking', 'gap'];
const filterParam = enumParam<Filter>(['all', ...statusOrder]);
const sortParam = enumParam<GapSort>(['none', 'gap-desc', 'gap-asc']);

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

const shortPath = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';

const statusRank = (s: RankingStatus | null) => (s ? statusOrder.indexOf(s) : statusOrder.length);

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

// ------------------------------------------------------------------ view model

export interface SubcategoryRow {
  node: SubcategoryNode;
  /** Per project site, in project order. */
  coverage: Array<{ pages: number; traffic: number }>;
  leader: number | null;
  gap: number;
  rec: Recommendation | undefined;
}

/** The node's direct children, each rolled up over its own subtree, in the default order. */
function childRows(
  tree: SubcategoryNode[],
  node: SubcategoryNode,
  sites: ProjectSite[],
  recommendations: Recommendation[],
): SubcategoryRow[] {
  return tree
    .filter((n) => n.parent_id === node.id)
    .map((n) => {
      const coverage = sites.map((s) => coverageOf(n, s.site.id));
      const cmp = compareRow(coverage.map((c) => c.traffic));
      return {
        node: n,
        coverage,
        leader: cmp.leader,
        gap: cmp.gap ?? 0,
        rec: recommendations.find((r) => r.rec_type === 'content_gap' && r.subcategory.id === n.id),
      };
    })
    .sort(
      (a, b) =>
        statusRank(a.node.status) - statusRank(b.node.status) ||
        b.node.keywords.search_volume - a.node.keywords.search_volume,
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
  const [sort, setSort] = useUrlState<GapSort>('sort', 'none', sortParam);

  const sites = useMemo(() => projectSites(project), [project]);
  const children = useMemo(
    () => childRows(tree, node, sites, recommendations),
    [tree, node, sites, recommendations],
  );

  const ancestors: SubcategoryNode[] = [];
  const byId = new Map(tree.map((n) => [n.id, n]));
  for (let p = node.parent_id; p != null; p = byId.get(p)?.parent_id ?? null) {
    const parent = byId.get(p);
    if (parent) ancestors.unshift(parent);
  }

  // Nothing labelled with this category on any site: say so rather than show rows of zeros.
  const hasData = node.coverage.some((c) => c.pages > 0 || c.traffic > 0);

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

      {hasData ? (
        <>
          <ComparisonCard node={node} sites={sites} />
          <Buckets rows={children} filter={filter} onFilterChange={setFilter} />
          <SubcategoriesTable
            project={project}
            sites={sites}
            rows={children}
            filter={filter}
            onFilterChange={setFilter}
            sort={sort}
            onSortChange={setSort}
            isPlanPending={isPlanPending}
            onPlanToggle={onPlanToggle}
          />
        </>
      ) : (
        <EmptyState
          title={`No data for ${node.display_name} yet`}
          aria-label="No data for this category"
        >
          No site has a page labelled with this category, so we show nothing rather than estimates.
          Comparisons and subcategories appear here once pages are mapped to it.
        </EmptyState>
      )}

      <SourceFooter>
        Traffic and page counts: DataForSEO and our page mapping. Each row covers the subcategory
        and everything under it.
      </SourceFooter>
    </>
  );
}

/** "Traffic gap to the leader", then traffic, pages and traffic per page for every site. */
function ComparisonCard({ node, sites }: { node: SubcategoryNode; sites: ProjectSite[] }) {
  const coverage = sites.map((s) => coverageOf(node, s.site.id));
  const { leader, gap } = compareRow(coverage.map((c) => c.traffic));
  const leaderName = leader !== null ? sites[leader]!.site.name : null;
  const you = sites[0]!.site.name;

  const rows = (
    value: (c: { pages: number; traffic: number }) => number,
    show: (v: number) => string,
  ) =>
    sites.map((s, i) => {
      const v = value(coverage[i]!);
      return { label: s.site.name, value: v, display: show(v), highlight: s.you, color: s.color };
    });

  return (
    <Card aria-label="Category comparison" padding="lg" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-body text-ink-3">
          {leader !== null && leader > 0
            ? `Traffic gap to the leader, ${leaderName}`
            : 'Traffic gap to the leader'}
          <InfoTip
            content={`The leading site's monthly organic traffic to ${node.display_name} pages minus ${you}'s. Zero when ${you} leads.`}
          />
        </span>
        <span className="flex flex-wrap items-baseline gap-2.5">
          <span className="text-display-sm font-medium tracking-metric tabular-nums">
            {formatValue(gap ?? 0)}
          </span>
          <span className="text-body text-muted">
            {leader === 0 ? `visits a month · ${you} leads` : 'visits a month'}
          </span>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-x-9 gap-y-7 max-lg:grid-cols-1">
        <ComparisonBars
          title="Organic traffic"
          info="Monthly organic visits to the site's pages in this category (DataForSEO estimate)"
          rows={rows((c) => c.traffic, formatValue)}
        />
        <ComparisonBars
          title="Category pages"
          info="The site's pages that our mapper labelled with this category or one under it"
          rows={rows((c) => c.pages, formatNumber)}
        />
        <ComparisonBars
          title="Traffic per page"
          info="Monthly organic traffic divided by category pages"
          rows={rows(
            (c) => (c.pages ? c.traffic / c.pages : 0),
            (v) => formatNumber(Math.round(v)),
          )}
        />
      </div>
    </Card>
  );
}

function Buckets({
  rows,
  filter,
  onFilterChange,
}: {
  rows: SubcategoryRow[];
  filter: Filter;
  onFilterChange: (f: Filter) => void;
}) {
  return (
    <Well aria-label="Subcategory buckets" columns={4}>
      {statusOrder.map((status) => {
        const inBucket = rows.filter((r) => r.node.status === status);
        // Competitor traffic in the bucket: the best competitor per row.
        const traffic = inBucket.reduce(
          (sum, r) => sum + Math.max(0, ...r.coverage.slice(1).map((c) => c.traffic)),
          0,
        );
        return (
          <BucketCard
            key={status}
            status={status}
            count={inBucket.length}
            traffic={formatValue(traffic)}
            info={bucketInfo[status]}
            selected={filter === status}
            onSelect={() => onFilterChange(filter === status ? 'all' : status)}
          />
        );
      })}
    </Well>
  );
}

function SubcategoriesTable({
  project,
  sites,
  rows: all,
  filter,
  onFilterChange,
  sort,
  onSortChange,
  isPlanPending,
  onPlanToggle,
}: {
  project: Project;
  sites: ProjectSite[];
  rows: SubcategoryRow[];
  filter: Filter;
  onFilterChange: (f: Filter) => void;
  sort: GapSort;
  onSortChange: (s: GapSort) => void;
  isPlanPending: (rec: Recommendation) => boolean;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
}) {
  const links = useLinks();
  const prefetch = usePrefetchSubcategory(project.id);
  const you = sites[0]!.site.name;

  const rows = useMemo(() => {
    const filtered = filter === 'all' ? all : all.filter((r) => r.node.status === filter);
    if (sort === 'none') return filtered;
    const dir = sort === 'gap-desc' ? -1 : 1;
    return [...filtered].sort((a, b) => dir * (a.gap - b.gap));
  }, [all, filter, sort]);
  const maxGap = Math.max(1, ...all.map((r) => r.gap));

  return (
    <Card aria-label="Subcategories">
      <CardHeader
        title="Subcategories"
        count={all.length}
        actions={
          <SegmentedControl
            aria-label="Filter by status"
            value={filter}
            onValueChange={onFilterChange}
            options={[
              { value: 'all', label: 'All' },
              ...statusOrder.map((s) => ({ value: s, label: rankingStatusMeta[s].label })),
            ]}
          />
        }
      />
      <Table minWidth={sites.length * 150 + 600}>
        <colgroup>
          <col />
          {sites.map((s) => (
            <col key={s.site.id} className="w-[150px]" />
          ))}
          <col className="w-[170px]" />
          <col className="w-[96px]" />
        </colgroup>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Subcategory</TableHeaderCell>
            {sites.map((s) => (
              <TableHeaderCell key={s.site.id} align="right">
                <SiteName name={s.site.name} color={s.color} />
              </TableHeaderCell>
            ))}
            <SortableHeaderCell
              align="right"
              sort={sort === 'gap-desc' ? 'desc' : sort === 'gap-asc' ? 'asc' : undefined}
              onSort={() => onSortChange(sort === 'gap-desc' ? 'gap-asc' : 'gap-desc')}
              showUnsorted
              info={`Monthly organic traffic of the row's leading site minus ${you}'s. Zero when ${you} leads.`}
            >
              Traffic gap
            </SortableHeaderCell>
            <TableHeaderCell align="right" srOnly>
              Action plan
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => {
            const n = r.node;
            const leaderColor = r.leader !== null ? sites[r.leader]!.color : undefined;
            return (
              <TableRow key={n.id}>
                <TableCell>
                  <Link
                    to={links.subcategory(n.id)}
                    className="block truncate font-medium text-ink"
                    title={n.display_name}
                    onMouseEnter={() => prefetch(n.id)}
                    onFocus={() => prefetch(n.id)}
                  >
                    {n.display_name}
                  </Link>
                  <span className="mt-1.5 flex min-w-0 items-center gap-2 text-caption text-muted">
                    {n.status ? (
                      <RankingStatusPill status={n.status} size="sm" />
                    ) : (
                      <Pill size="sm">No data</Pill>
                    )}
                    <span className="truncate font-mono" title={n.url ?? undefined}>
                      {n.url ? shortPath(n.url) : `Not on ${you}'s site`}
                    </span>
                    {n.child_count > 0 && (
                      <Link
                        to={links.category(n.id)}
                        className="shrink-0 whitespace-nowrap text-ink-3 hover:text-ink"
                      >
                        {n.child_count} {n.child_count === 1 ? 'subcategory' : 'subcategories'}
                      </Link>
                    )}
                  </span>
                </TableCell>
                {sites.map((s, i) => {
                  const c = r.coverage[i]!;
                  const none = !c.pages && !c.traffic;
                  return (
                    <SiteValueCell
                      key={s.site.id}
                      color={s.color}
                      winner={r.leader === i}
                      value={none ? 'No page' : formatNumber(c.traffic)}
                      tone={none ? 'empty' : undefined}
                      sub={
                        none
                          ? undefined
                          : `${formatNumber(c.pages)} ${c.pages === 1 ? 'page' : 'pages'}`
                      }
                    />
                  );
                })}
                <TableCell align="right">
                  <CellStack
                    primary={formatNumber(r.gap)}
                    primaryClassName={cn(
                      'text-[14.5px] font-semibold',
                      r.gap > 0 ? 'text-ink' : 'text-success-fg',
                    )}
                    secondary={gapNote(r, sites)}
                  />
                  <BarTrack
                    value={r.gap}
                    max={maxGap}
                    size="sm"
                    align="end"
                    color={leaderColor}
                    className="mt-1.5"
                  />
                </TableCell>
                <TableCell align="right">
                  {r.rec && (
                    <PlanToggleButton
                      added={r.rec.in_plan}
                      aria-busy={isPlanPending(r.rec) || undefined}
                      addLabel="+ Add"
                      itemName={n.display_name}
                      onToggle={(add) => onPlanToggle(r.rec!, add)}
                    />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <TableFooter>
        <span className="flex flex-wrap items-center gap-5">
          <span className="text-muted tabular-nums">
            {rows.length} of {all.length}
          </span>
          <span className="inline-flex items-center gap-2 text-ink-4">
            <span
              aria-hidden
              className="inline-block size-3 rounded-[3px] border border-info-wash-line bg-info-wash"
            />
            Shaded and bold: the site with the most traffic in that row
          </span>
        </span>
      </TableFooter>
    </Card>
  );
}

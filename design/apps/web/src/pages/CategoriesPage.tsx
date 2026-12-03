import { useMemo } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  AvatarStack,
  BarTrack,
  Button,
  Card,
  CardHeader,
  CellStack,
  ChartLegend,
  PageHeader,
  Pill,
  PlanToggleButton,
  PriorityBucketCard,
  PriorityPill,
  QuadrantChart,
  SegmentedControl,
  SiteName,
  SiteValueCell,
  SortableHeaderCell,
  StatTile,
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
  priorityTierMeta,
  type PriorityTier,
} from '@metamenu/ui';
import { useCategoryPlanToggle, usePlanToggle } from '../api/mutations';
import { projectQueries } from '../api/queries';
import type { PlanItem, Project, Recommendation } from '../api/types';
import { usePrefetchProps } from '../app/prefetch';
import { useLinks, useProject, useProjectId } from '../app/project';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import {
  HIGH_PRIORITY_GAP,
  MEDIUM_PRIORITY_GAP,
  categoryRows,
  categoryTotals,
  priorityOrder,
  type CategoryRow,
} from '../domain/categories';
import { gapNote, projectSites, type ProjectSite } from '../domain/compare';
import { categoryItemOf, newPageRecOf, planEvidence } from '../domain/plan';
import { niceTicks } from '../lib/chartAxis';
import { enumParam, useUrlState } from '../lib/urlState';

type Filter = PriorityTier | 'all';
type GapSort = 'gap-desc' | 'gap-asc';

const filterParam = enumParam<Filter>(['all', ...priorityOrder]);
const sortParam = enumParam<GapSort>(['gap-desc', 'gap-asc']);

/** How many circles may get a name next to them: the biggest markets, where the labels fit. */
const LABELLED_POINTS = 12;

/** Big numbers compact (55.7K), small ones exact (8,445). */
const formatValue = (v: number) => (Math.abs(v) >= 10_000 ? formatCompact(v) : formatNumber(v));
const formatShare = (v: number | null) => (v === null ? '–' : `${(v * 100).toFixed(1)}%`);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** The tier's pill text: "Target leads" rather than "You lead". */
const tierLabel = (tier: PriorityTier, client: string) =>
  tier === 'leads' ? `${client} leads` : priorityTierMeta[tier].label;

function tierInfo(tier: PriorityTier, client: string): string {
  switch (tier) {
    case 'high':
      return `A competitor leads by ${formatNumber(HIGH_PRIORITY_GAP)} or more visits a month`;
    case 'medium':
      return `A competitor leads by ${formatNumber(MEDIUM_PRIORITY_GAP)} to ${formatNumber(HIGH_PRIORITY_GAP)} visits a month`;
    case 'low':
      return `A competitor leads by less than ${formatNumber(MEDIUM_PRIORITY_GAP)} visits a month`;
    case 'leads':
      return `${client} has the most organic traffic in the category`;
  }
}

type CategoryPlan = ReturnType<typeof useCategoryPlanToggle>;
type TreeNode = CategoryRow['node'];

/** A category with product types under it opens its Category page; a leaf, its own page. */
const categoryHref = (links: ReturnType<typeof useLinks>, n: TreeNode) =>
  n.child_count > 0 ? links.category(n.id) : links.subcategory(n.id);
const categoryPrefetch = (prefetchProps: ReturnType<typeof usePrefetchProps>, n: TreeNode) =>
  n.child_count > 0 ? prefetchProps('category') : prefetchProps('subcategory', n.id);

// ------------------------------------------------------------------ data loading

export function CategoriesPage() {
  const projectId = useProjectId();
  const project = useProject();
  // Both are shared with the sidebar and the Category page, so usually already cached.
  const tree = useQuery(projectQueries.tree(projectId));
  const recs = useQuery(projectQueries.recommendations(projectId));
  const planItems = useQuery(projectQueries.planItems(projectId));
  const plan = usePlanToggle(projectId);
  const categoryPlan = useCategoryPlanToggle(projectId);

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
  if (!project || !tree.data) return <PageSkeleton label="Loading the categories" tiles={4} />;

  return (
    <>
      <CategoriesView
        project={project}
        tree={tree.data}
        recommendations={recs.data ?? []}
        isPlanPending={plan.isPending}
        onPlanToggle={plan.toggle}
        planItems={planItems.data}
        categoryPlan={categoryPlan}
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

function CategoriesView({
  project,
  tree,
  recommendations,
  isPlanPending,
  onPlanToggle,
  planItems,
  categoryPlan,
}: {
  project: Project;
  tree: Parameters<typeof categoryRows>[0];
  recommendations: Recommendation[];
  isPlanPending: (rec: Recommendation) => boolean;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
  planItems: PlanItem[] | undefined;
  categoryPlan: CategoryPlan;
}) {
  const links = useLinks();
  const [filter, setFilter] = useUrlState<Filter>('priority', 'all', filterParam);
  const [sort, setSort] = useUrlState<GapSort>('sort', 'gap-desc', sortParam);

  const sites = useMemo(() => projectSites(project), [project]);
  const rows = useMemo(() => categoryRows(tree, sites), [tree, sites]);
  const totals = categoryTotals(rows);
  const client = project.client.name;

  const kpis = [
    {
      label: `${client} category traffic`,
      value: formatValue(totals.clientTraffic),
      sub: `visits a month across ${formatNumber(totals.categories)} categories`,
      info: `Monthly organic traffic to ${client}'s pages in these categories`,
    },
    {
      label: 'Total traffic gap',
      value: formatValue(totals.gap),
      sub: 'visits a month behind the leaders',
      info: `Every category's traffic gap added up: the leading site minus ${client}`,
    },
    {
      label: `Categories ${client} leads`,
      value: `${formatNumber(totals.leads)} of ${formatNumber(totals.categories)}`,
      sub:
        project.competitors.length === 1
          ? `more traffic than ${project.competitors[0]!.name}`
          : 'more traffic than every competitor',
      info: `Categories where ${client} has more organic traffic than every competitor`,
    },
    {
      label: `${client} share of traffic`,
      value: formatShare(totals.share),
      sub: 'of all sites combined',
      info: `${client}'s traffic divided by the traffic of every site in the project`,
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="text-body text-muted">{rows[0]?.department ?? 'All departments'}</span>
        }
        title="Categories"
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

      <section aria-label="Category totals" className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
        {kpis.map((k) => (
          <StatTile key={k.label} {...k} />
        ))}
      </section>

      <Well aria-label="Priority groups" columns={4}>
        {priorityOrder.map((tier) => {
          const inTier = rows.filter((r) => r.tier === tier);
          return (
            <PriorityBucketCard
              key={tier}
              tier={tier}
              label={tierLabel(tier, client)}
              count={inTier.length}
              traffic={formatValue(inTier.reduce((sum, r) => sum + (r.gap ?? 0), 0))}
              trafficLabel="Traffic gap"
              info={tierInfo(tier, client)}
              selected={filter === tier}
              onSelect={() => setFilter(filter === tier ? 'all' : tier)}
            />
          );
        })}
      </Well>

      <FocusCard rows={rows} client={client} />

      <CategoriesTable
        sites={sites}
        rows={rows}
        filter={filter}
        onFilterChange={setFilter}
        sort={sort}
        onSortChange={setSort}
        recommendations={recommendations}
        isPlanPending={isPlanPending}
        onPlanToggle={onPlanToggle}
        planItems={planItems}
        categoryPlan={categoryPlan}
      />
    </>
  );
}

/** "Where to focus": each category by the client's share (across) and market size (up). */
function FocusCard({ rows, client }: { rows: CategoryRow[]; client: string }) {
  const links = useLinks();
  const prefetchProps = usePrefetchProps();
  // Biggest markets first: the chart labels points in this order and drops labels that collide.
  const plotted = rows
    .filter((r) => r.share !== null && r.tier !== null)
    .sort((a, b) => b.combined - a.combined);
  const yTicks = niceTicks(Math.max(0, ...plotted.map((r) => r.combined)));
  const yMax = yTicks[0]!;
  const maxGap = Math.max(1, ...plotted.map((r) => r.gap ?? 0));
  const labelled = new Set(plotted.slice(0, LABELLED_POINTS).map((r) => r.node.id));

  return (
    <Card aria-label="Where to focus" padding="md" className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-title font-semibold">Where to focus</h2>
          <span className="text-small text-ink-4">
            Each circle is a category. Further right means a larger {client} share, higher means
            more traffic at stake, and a bigger circle means a larger traffic gap.
          </span>
        </div>
        <ChartLegend
          aria-label="Priority"
          className="gap-3.5 text-caption"
          items={priorityOrder.map((t) => ({
            key: t,
            label: tierLabel(t, client),
            color: priorityTierMeta[t].color,
            shape: 'square' as const,
          }))}
        />
      </div>
      {plotted.length === 0 ? (
        <p className="m-0 py-10 text-center text-small text-muted">
          No category has traffic on any site yet.
        </p>
      ) : (
        <QuadrantChart
          aria-label={`${plotted.length} categories plotted by ${client}'s share of traffic against the combined traffic of every site; circle size shows the traffic gap`}
          points={plotted.map((r) => ({
            key: String(r.node.id),
            label: r.node.display_name,
            x: r.share!,
            y: r.combined,
            radius: 5 + 17 * Math.sqrt((r.gap ?? 0) / maxGap),
            color: priorityTierMeta[r.tier!].color,
            title: `${r.node.display_name}: ${client} share ${formatShare(r.share)}, combined traffic ${formatNumber(r.combined)}, traffic gap ${formatNumber(r.gap ?? 0)}`,
            showLabel: labelled.has(r.node.id),
            href: categoryHref(links, r.node),
          }))}
          renderLink={(p, props) => {
            const node = plotted.find((r) => String(r.node.id) === p.key)!.node;
            return <Link to={p.href!} {...props} {...categoryPrefetch(prefetchProps, node)} />;
          }}
          yMax={yMax}
          yTicks={yTicks}
          formatY={(v) => (v ? formatCompact(v) : '0')}
          xTicks={[0, 0.25, 0.5, 0.75, 1]}
          formatX={(v) => `${Math.round(v * 100)}%`}
          xDivider={0.5}
          // A quarter of the top sits halfway up on the square-root scale.
          yDivider={yMax / 4}
          quadrants={{
            topLeft: { title: 'Grow here', text: `Big market, low ${client} share` },
            topRight: { title: 'Protect the lead', text: 'Big market, strong share' },
            bottomLeft: { title: 'Low return', text: 'Small market, low share' },
            bottomRight: { title: 'Hold steady', text: 'Small market, strong share' },
          }}
        />
      )}
      <div className="flex flex-wrap justify-between gap-2 text-caption text-muted">
        <span>{client}&apos;s share of organic traffic. The dashed line is an even split.</span>
        <span>Height: combined monthly organic traffic of every site.</span>
      </div>
    </Card>
  );
}

function CategoriesTable({
  sites,
  rows: all,
  filter,
  onFilterChange,
  sort,
  onSortChange,
  recommendations,
  isPlanPending,
  onPlanToggle,
  planItems,
  categoryPlan,
}: {
  sites: ProjectSite[];
  rows: CategoryRow[];
  filter: Filter;
  onFilterChange: (f: Filter) => void;
  sort: GapSort;
  onSortChange: (s: GapSort) => void;
  recommendations: Recommendation[];
  isPlanPending: (rec: Recommendation) => boolean;
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
  planItems: PlanItem[] | undefined;
  categoryPlan: CategoryPlan;
}) {
  const links = useLinks();
  const prefetchProps = usePrefetchProps();
  const client = sites[0]!.site.name;

  const rows = useMemo(() => {
    const filtered = filter === 'all' ? all : all.filter((r) => r.tier === filter);
    const dir = sort === 'gap-desc' ? -1 : 1;
    return [...filtered].sort(
      (a, b) =>
        dir * ((a.gap ?? 0) - (b.gap ?? 0)) ||
        b.combined - a.combined ||
        a.node.display_name.localeCompare(b.node.display_name),
    );
  }, [all, filter, sort]);
  const maxGap = Math.max(1, ...all.map((r) => r.gap ?? 0));

  return (
    <Card aria-label="Categories">
      <CardHeader
        title="Categories"
        count={all.length}
        actions={
          <SegmentedControl
            aria-label="Filter by priority"
            value={filter}
            onValueChange={onFilterChange}
            options={[
              { value: 'all', label: 'All' },
              ...priorityOrder.map((t) => ({ value: t, label: tierLabel(t, client) })),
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
            <TableHeaderCell>Category</TableHeaderCell>
            {sites.map((s) => (
              <TableHeaderCell key={s.site.id} align="right">
                <SiteName name={s.site.name} color={s.color} />
              </TableHeaderCell>
            ))}
            <SortableHeaderCell
              align="right"
              sort={sort === 'gap-desc' ? 'desc' : 'asc'}
              onSort={() => onSortChange(sort === 'gap-desc' ? 'gap-asc' : 'gap-desc')}
              info={`Monthly organic traffic of the category's leading site minus ${client}'s. Zero when ${client} leads.`}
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
            const href = categoryHref(links, n);
            const prefetch = categoryPrefetch(prefetchProps, n);
            const rec = newPageRecOf(recommendations, n.id);
            const leaderColor = r.leader !== null ? sites[r.leader]!.color : undefined;
            // No recommendation covers it: the row's own plan item (waits for the plan to load).
            const own = rec || !planItems ? undefined : categoryItemOf(planItems, n.id);
            return (
              <TableRow key={n.id}>
                <TableCell>
                  <Link
                    to={href}
                    className="block truncate font-medium text-ink"
                    title={n.display_name}
                    {...prefetch}
                  >
                    {n.display_name}
                  </Link>
                  <span className="mt-1.5 flex min-w-0 items-center gap-2 text-caption text-muted">
                    {r.tier ? (
                      <PriorityPill tier={r.tier} label={tierLabel(r.tier, client)} size="sm" />
                    ) : (
                      <Pill size="sm">No traffic yet</Pill>
                    )}
                    <span className="truncate">
                      {r.department}
                      {r.productTypes > 0 &&
                        ` · ${formatNumber(r.productTypes)} product ${r.productTypes === 1 ? 'type' : 'types'}`}
                      {r.proposed > 0 && ` · ${formatNumber(r.proposed)} proposed`}
                    </span>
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
                      // Pages earning traffic, as on the Category screen; hover for every page.
                      sub={
                        none ? undefined : (
                          <span
                            title={`${formatNumber(c.pages)} ${c.pages === 1 ? 'page' : 'pages'} in all, with no traffic included`}
                          >
                            {formatNumber(c.ranking_pages)}{' '}
                            {c.ranking_pages === 1 ? 'ranking page' : 'ranking pages'}
                          </span>
                        )
                      }
                    />
                  );
                })}
                <TableCell align="right">
                  <CellStack
                    primary={formatNumber(r.gap ?? 0)}
                    primaryClassName={cn(
                      'text-[14.5px] font-semibold',
                      (r.gap ?? 0) > 0 ? 'text-ink' : 'text-success-fg',
                    )}
                    secondary={gapNote(r, sites)}
                  />
                  <BarTrack
                    value={r.gap ?? 0}
                    max={maxGap}
                    size="sm"
                    align="end"
                    color={leaderColor}
                    className="mt-1.5"
                  />
                </TableCell>
                <TableCell align="right">
                  {rec ? (
                    <PlanToggleButton
                      added={rec.in_plan}
                      aria-busy={isPlanPending(rec) || undefined}
                      addLabel="+ Add"
                      itemName={n.display_name}
                      onToggle={(add) => onPlanToggle(rec, add)}
                    />
                  ) : (
                    planItems && (
                      <PlanToggleButton
                        added={own !== undefined}
                        aria-busy={categoryPlan.isPending(n.id) || undefined}
                        addLabel="+ Add"
                        itemName={n.display_name}
                        onToggle={(add) =>
                          categoryPlan.toggle(
                            add || !own
                              ? {
                                  add: true,
                                  input: {
                                    subcategoryId: n.id,
                                    name: n.display_name,
                                    clientHasPage: r.coverage[0]!.pages > 0,
                                    evidence: planEvidence(
                                      r,
                                      sites.map((s) => s.site.name),
                                    ),
                                  },
                                }
                              : { add: false, item: own },
                          )
                        }
                      />
                    )
                  )}
                </TableCell>
              </TableRow>
            );
          })}
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={sites.length + 3} className="py-8 text-center text-muted">
                No categories in this group.
              </TableCell>
            </TableRow>
          )}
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
          <span className="text-ink-4">
            Priority: high for a gap of {formatCompact(HIGH_PRIORITY_GAP)} or more, medium for{' '}
            {formatCompact(MEDIUM_PRIORITY_GAP)} to {formatCompact(HIGH_PRIORITY_GAP)}, low under{' '}
            {formatCompact(MEDIUM_PRIORITY_GAP)}
          </span>
        </span>
      </TableFooter>
    </Card>
  );
}

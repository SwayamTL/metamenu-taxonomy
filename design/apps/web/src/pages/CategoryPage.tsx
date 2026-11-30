import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Download } from 'lucide-react';
import {
  AvatarStack,
  BarTrack,
  Breadcrumb,
  BreadcrumbItem,
  BucketCard,
  Button,
  Card,
  CardHeader,
  CellStack,
  ChartLegend,
  ComparisonBars,
  InfoTip,
  LineChart,
  PageHeader,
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
  chartPalette,
  cn,
  formatNumber,
  formatSigned,
  rankingStatusMeta,
  type RankingStatus,
} from '@metamenu/ui';
import {
  bucketTotals,
  buckets,
  compareSites,
  subcategories,
  trendMonths,
  trendSeries,
} from '../mocks/category';
import { project, routes } from '../mocks/project';

type Filter = RankingStatus | 'all';

const trendColors = [
  { color: chartPalette.brand, width: 2.25 },
  { color: chartPalette.slate },
  { color: chartPalette.silver },
  { color: chartPalette.stone, dashed: true },
];

function comparisonRows(value: (s: (typeof compareSites)[number]) => number, display: (v: number) => string) {
  return compareSites.map((s) => ({
    label: s.name,
    value: value(s),
    display: display(value(s)),
    highlight: s.you,
  }));
}

export function CategoryPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const [plan, setPlan] = useState<string[]>(['French door refrigerators', 'Garage refrigerators']);

  const rows = filter === 'all' ? subcategories : subcategories.filter((r) => r.status === filter);
  const maxGap = Math.max(...subcategories.map((r) => Math.abs(r.you - r.top)));
  const series = trendSeries.map((s, i) => ({ ...s, ...trendColors[i]! }));

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumb>
            <BreadcrumbItem>Appliances</BreadcrumbItem>
            <BreadcrumbItem current>Refrigerators</BreadcrumbItem>
          </Breadcrumb>
        }
        title="Refrigerators"
        actions={
          <>
            <Button asChild>
              <Link to={routes.competitors}>
                <AvatarStack initials={['HD', 'L', 'A']} />3 competitors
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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-body text-ink-3">
              Traffic gap to Home Depot
              <InfoTip content="Your monthly organic traffic to refrigerator pages minus Home Depot's" />
            </span>
            <span className="flex items-baseline gap-2.5">
              <span className="text-display-sm font-medium tabular-nums tracking-metric">
                {'−'}79.6K
              </span>
              <span className="text-body text-muted">visits a month</span>
            </span>
          </div>
          <span className="text-small text-muted">Nov 2026</span>
        </div>
        <div className="grid grid-cols-3 gap-x-9 gap-y-7 max-lg:grid-cols-1">
          <ComparisonBars
            title="Organic traffic"
            rows={comparisonRows((s) => s.traffic, (v) => `${v.toFixed(1)}K`)}
          />
          <ComparisonBars
            title="Ranking pages"
            info="Category, product and content pages that earn organic traffic in this category"
            rows={comparisonRows((s) => s.pages, (v) => formatNumber(v))}
          />
          <ComparisonBars
            title="Traffic per page"
            info="Monthly organic traffic divided by ranking pages"
            rows={comparisonRows((s) => (s.traffic * 1000) / s.pages, (v) => String(Math.round(v)))}
          />
        </div>
      </Card>

      <Well aria-label="Subcategory buckets" columns={4}>
        {buckets.map((b) => (
          <BucketCard
            key={b.status}
            status={b.status}
            count={b.count}
            traffic={b.traffic}
            info={b.info}
            selected={filter === b.status}
            onSelect={() => setFilter(filter === b.status ? 'all' : b.status)}
          />
        ))}
      </Well>

      <Card padding="md" className="flex flex-col gap-[22px] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-body font-semibold text-ink-2">Organic traffic, last 12 months</h2>
          <ChartLegend aria-label="Sites" items={series} />
        </div>
        <LineChart
          aria-label="Organic traffic to refrigerator pages, last 12 months"
          series={series}
          labels={trendMonths}
          tickLabels={trendMonths.map((m) => m.slice(0, 3))}
          xTickStep={4}
          height={200}
          yMax={130}
          yTicks={[120, 80, 40, 0]}
          sortTooltip
          formatValue={(v) => `${v.toFixed(1)}K`}
          formatTick={(v) => (v ? `${v}K` : '0')}
        />
      </Card>

      <Card aria-label="Subcategories">
        <CardHeader
          title="Subcategories"
          count={bucketTotals.all}
          actions={
            <SegmentedControl
              aria-label="Filter by status"
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                ...buckets.map((b) => ({ value: b.status, label: rankingStatusMeta[b.status].label })),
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
              <TableHeaderCell align="right" info="Your monthly organic traffic, with the top competitor's below it">
                Traffic
              </TableHeaderCell>
              <TableHeaderCell align="right" info="Your traffic minus the top competitor's">
                Traffic gap
              </TableHeaderCell>
              <TableHeaderCell align="right">Pages</TableHeaderCell>
              <TableHeaderCell align="right" srOnly>
                Action plan
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => {
              const gap = r.you - r.top;
              const inPlan = plan.includes(r.name);
              return (
                <TableRow key={r.name}>
                  <TableCell>
                    <CellStack
                      primary={
                        <Link to={routes.subcategory()} className="block truncate text-ink" title={r.name}>
                          {r.name}
                        </Link>
                      }
                      secondary={r.url}
                      monoSecondary
                    />
                  </TableCell>
                  <TableCell>
                    <RankingStatusPill status={r.status} />
                  </TableCell>
                  <TableCell align="right" className="text-ink-3">
                    {formatNumber(r.volume)}
                  </TableCell>
                  <TableCell align="right">
                    <CellStack primary={formatNumber(r.you)} secondary={`${r.topSite} ${formatNumber(r.top)}`} />
                  </TableCell>
                  <TableCell align="right">
                    <span className={cn('block', gap >= 0 ? 'font-medium text-success-fg' : 'text-ink')}>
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
                    {r.pagesYou} / {r.pagesTop}
                  </TableCell>
                  <TableCell align="right">
                    <PlanToggleButton
                      added={inPlan}
                      addLabel="+ Add"
                      itemName={r.name}
                      onToggle={(add) =>
                        setPlan((p) => (add ? [...p, r.name] : p.filter((n) => n !== r.name)))
                      }
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <TableFooter>
          <span className="tabular-nums text-muted">
            {rows.length} of {bucketTotals[filter]}
          </span>
          <Link to={routes.subcategory()} className="inline-flex items-center gap-1.5 font-medium">
            View all
            <ArrowRight size={14} aria-hidden />
          </Link>
        </TableFooter>
      </Card>

      <SourceFooter>Traffic, search volume and rankings: {project.source}</SourceFooter>
    </>
  );
}

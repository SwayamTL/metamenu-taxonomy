import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  BarTrack,
  Button,
  Card,
  CardHeader,
  ChartLegend,
  InfoTip,
  LineChart,
  PageHeader,
  Pill,
  SegmentedControl,
  SiteName,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  chartPalette,
  cn,
  formatCompact,
  formatNumber,
} from '@metamenu/ui';
import { projectQueries } from '../api/queries';
import type { Project, SiteSummary } from '../api/types';
import { useProject, useProjectId } from '../app/project';
import { QueryError } from '../components/QueryError';
import { projectSites } from '../domain/compare';
import { niceTicks } from '../lib/chartAxis';
import { enumParam, useUrlState } from '../lib/urlState';
import {
  pageTypeHistory,
  rankingPagesByType,
  trafficMix,
  type HistoryMetric,
  type PageType,
} from '../mocks/competitors';
import { trafficMonths } from '../mocks/overview';

const metricParam = enumParam<HistoryMetric>(['traffic', 'pages']);

const monthLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

/** Each site's colour by name (the sample data is keyed by name). */
function useSiteColors(project: Project | null) {
  return useMemo(() => {
    const sites = project ? projectSites(project) : [];
    return (name: string) => ({
      color: sites.find((s) => s.site.name === name)?.color ?? chartPalette.slate,
      you: sites[0]?.site.name === name,
    });
  }, [project]);
}

function SampleBadge() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Pill tone="warning" size="sm">
        Sample data
      </Pill>
      <InfoTip content="We don't classify the sites' ranking pages by type yet. These figures show what this section will look like." />
    </span>
  );
}

export function CompetitorsPage() {
  const projectId = useProjectId();
  const project = useProject();
  const sites = useQuery(projectQueries.competitors(projectId));
  const month = sites.data?.find((s) => s.stats_month)?.stats_month;

  return (
    <>
      <PageHeader
        title="Competitors"
        actions={
          <Button variant="primary">
            <Download size={16} aria-hidden />
            Export
          </Button>
        }
      />

      <Card aria-label="Site traffic">
        <CardHeader
          title="Site traffic"
          addon={month && <span className="text-small text-muted">{monthLabel(month)}</span>}
        />
        {sites.error ? (
          <div className="px-6 pb-6">
            <QueryError
              title="Couldn't load the sites"
              error={sites.error}
              onRetry={() => void sites.refetch()}
            />
          </div>
        ) : sites.data ? (
          <SiteTrafficTable sites={sites.data} />
        ) : (
          <div role="status" aria-busy="true" aria-label="Loading the sites" className="px-6 pb-6">
            <Skeleton className="h-[170px]" />
          </div>
        )}
      </Card>

      <CollectionPerformanceCard project={project} />
    </>
  );
}

/** Whole-site traffic and ranking pages per site, from site_stats (as on the Overview), biggest first. */
function SiteTrafficTable({ sites }: { sites: SiteSummary[] }) {
  const rows = [...sites].sort((a, b) => (b.total_traffic ?? -1) - (a.total_traffic ?? -1));
  return (
    <Table minWidth={1000}>
      <colgroup>
        <col />
        <col className="w-[240px]" />
        <col className="w-[240px]" />
        <col className="w-[220px]" />
      </colgroup>
      <TableHead>
        <TableRow>
          <TableHeaderCell>Site</TableHeaderCell>
          <TableHeaderCell
            align="right"
            info="Monthly organic and paid traffic, the Overview's total traffic"
          >
            Traffic a month
          </TableHeaderCell>
          <TableHeaderCell
            align="right"
            info="Pages that rank and earn organic traffic in the US. A dash: not loaded for that site yet."
          >
            Ranking pages
          </TableHeaderCell>
          <TableHeaderCell align="right" info="Monthly traffic divided by ranking pages">
            Traffic per page
          </TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((s) => {
          const you = s.role === 'client';
          const traffic = s.total_traffic ?? null;
          const pages = s.ranking_pages ?? null;
          return (
            <TableRow key={s.site.id} tone={you ? 'selected' : 'default'}>
              <TableCell className={cn('whitespace-nowrap', you && 'font-medium')}>
                {s.site.name}
              </TableCell>
              <TableCell align="right">{traffic === null ? '–' : formatNumber(traffic)}</TableCell>
              <TableCell align="right">{pages === null ? '–' : formatNumber(pages)}</TableCell>
              <TableCell align="right">
                {traffic !== null && pages ? (traffic / pages).toFixed(1) : '–'}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** Collection pages only: traffic, pages and traffic per page per site, then their 24-month trend. */
function CollectionPerformanceCard({ project }: { project: Project | null }) {
  const type: PageType = 'collection';
  const [metric, setMetric] = useUrlState<HistoryMetric>('metric', 'traffic', metricParam);
  const colorOf = useSiteColors(project);

  const rows = trafficMix
    .map((m) => ({ name: m.name, traffic: m[type], pages: rankingPagesByType[type][m.name] ?? 0 }))
    .sort((a, b) => b.traffic - a.traffic);
  const maxTraffic = Math.max(1, ...rows.map((r) => r.traffic));

  const series = rows
    .map((r) => ({
      key: r.name,
      label: r.name,
      color: colorOf(r.name).color,
      width: colorOf(r.name).you ? 2.5 : 1.75,
      data: pageTypeHistory(r.name, type, metric),
    }))
    .sort((a, b) => b.data[23]! - a.data[23]!);
  const yTicks = niceTicks(Math.max(0, ...series.flatMap((s) => s.data)));
  const metricLabel = metric === 'traffic' ? 'Organic traffic' : 'Ranking pages';
  const range = `${trafficMonths[0]!.long} to ${trafficMonths[23]!.long}`;

  return (
    <Card aria-label="Collection page performance">
      <div className="flex flex-col gap-1 px-6 py-5">
        <span className="inline-flex items-center gap-2.5">
          <h2 className="m-0 text-heading font-medium tracking-heading">
            Collection page performance
          </h2>
          <SampleBadge />
        </span>
        <span className="text-small text-muted">
          Collection pages only: category and subcategory listing pages.
        </span>
      </div>
      <Table minWidth={860}>
        <colgroup>
          <col />
          <col className="w-[280px]" />
          <col className="w-[170px]" />
          <col className="w-[200px]" />
        </colgroup>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Website</TableHeaderCell>
            <TableHeaderCell align="right">Monthly organic traffic</TableHeaderCell>
            <TableHeaderCell align="right">Ranking pages</TableHeaderCell>
            <TableHeaderCell
              align="right"
              info="Monthly organic traffic divided by ranking pages, for collection pages"
            >
              Avg. traffic per page
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => {
            const site = colorOf(r.name);
            return (
              <TableRow key={r.name} tone={site.you ? 'selected' : 'default'}>
                <TableCell>
                  <SiteName name={r.name} color={site.color} you={site.you} size="md" />
                </TableCell>
                <TableCell align="right">
                  <span className="flex items-center justify-end gap-3.5">
                    <BarTrack
                      value={r.traffic}
                      max={maxTraffic}
                      color={site.color}
                      size="sm"
                      className="w-[110px] shrink"
                    />
                    <span className="min-w-24 font-medium">{formatNumber(r.traffic)}</span>
                  </span>
                </TableCell>
                <TableCell align="right">{formatNumber(r.pages)}</TableCell>
                <TableCell align="right">
                  {r.pages ? (r.traffic / r.pages).toFixed(1) : '–'}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="flex flex-col gap-5 border-t border-line-faint p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-title font-semibold">{metricLabel}, collection pages</h3>
            <span className="text-small text-muted">Monthly, {range}</span>
          </div>
          <SegmentedControl
            aria-label="Metric"
            value={metric}
            onValueChange={setMetric}
            options={[
              { value: 'traffic', label: 'Organic traffic' },
              { value: 'pages', label: 'Ranking pages' },
            ]}
          />
        </div>
        <ChartLegend
          aria-label="Sites"
          className="gap-[18px] text-small"
          items={series.map((s) => ({ key: s.key, label: s.label, color: s.color }))}
        />
        <LineChart
          aria-label={`Monthly ${metricLabel.toLowerCase()} for collection pages, ${range}`}
          series={series}
          labels={trafficMonths.map((m) => m.long)}
          xTickStep={4}
          yMax={yTicks[0]!}
          yTicks={yTicks}
          height={240}
          sortTooltip
          formatValue={(v) =>
            metric === 'traffic' ? formatCompact(v) : formatNumber(Math.round(v))
          }
          formatTick={(v) => (v ? formatCompact(v) : '0')}
        />
      </div>
    </Card>
  );
}

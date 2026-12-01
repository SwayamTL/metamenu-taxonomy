import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Settings2 } from 'lucide-react';
import {
  BarTrack,
  Button,
  Card,
  CardHeader,
  ChartLegend,
  IconButton,
  InfoTip,
  LineChart,
  PageHeader,
  Pill,
  SegmentedControl,
  SiteName,
  Skeleton,
  SourceFooter,
  StackedBar,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tooltip,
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
  pageTypes,
  rankingPagesByType,
  trafficMix,
  type HistoryMetric,
  type PageType,
} from '../mocks/competitors';
import { trafficMonths } from '../mocks/overview';

const typeColors: Record<PageType, { color: string; text: string }> = {
  collection: { color: chartPalette.brand, text: 'var(--color-on-brand)' },
  product: { color: chartPalette.ink, text: 'var(--color-on-brand)' },
  blog: { color: chartPalette.stone, text: 'var(--color-ink)' },
  other: { color: chartPalette.mist, text: 'var(--color-ink-3)' },
};

const pageTypeParam = enumParam<PageType>(['collection', 'product', 'blog', 'other']);
const metricParam = enumParam<HistoryMetric>(['traffic', 'pages']);
const otherParam = enumParam(['hide', 'show'] as const);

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

      <Card aria-label="Organic traffic">
        <CardHeader title="Organic traffic" />
        {sites.error ? (
          <div className="px-6 pb-6">
            <QueryError
              title="Couldn't load the sites"
              error={sites.error}
              onRetry={() => void sites.refetch()}
            />
          </div>
        ) : sites.data ? (
          <OrganicTrafficTable sites={sites.data} />
        ) : (
          <div role="status" aria-busy="true" aria-label="Loading the sites" className="px-6 pb-6">
            <Skeleton className="h-[170px]" />
          </div>
        )}
      </Card>

      <TrafficMixCard project={project} />
      <PageTypePerformanceCard project={project} />

      <SourceFooter>
        Organic traffic: DataForSEO Labs{month ? `, ${monthLabel(month)}` : ''}. Page types: sample
        data until the sites&apos; ranking pages are classified.
      </SourceFooter>
    </>
  );
}

/** Whole-site organic traffic per site, from site_stats, biggest first. */
function OrganicTrafficTable({ sites }: { sites: SiteSummary[] }) {
  const rows = [...sites].sort((a, b) => (b.organic_traffic ?? -1) - (a.organic_traffic ?? -1));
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
          <TableHeaderCell align="right">Organic traffic a month</TableHeaderCell>
          <TableHeaderCell
            align="right"
            info="Pages that rank and earn organic traffic. Not loaded yet: it needs DataForSEO's domain overview."
          >
            Ranking pages
          </TableHeaderCell>
          <TableHeaderCell align="right" info="Monthly organic traffic divided by ranking pages">
            Traffic per page
          </TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((s) => {
          const you = s.role === 'client';
          const traffic = s.organic_traffic ?? null;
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

/** Each site's organic traffic split by page type, as shares. */
function TrafficMixCard({ project }: { project: Project | null }) {
  const [other, setOther] = useUrlState('other', 'hide', otherParam);
  const colorOf = useSiteColors(project);
  const shownTypes = other === 'hide' ? pageTypes.filter((t) => t.key !== 'other') : pageTypes;
  const totalOf = (row: (typeof trafficMix)[number]) =>
    shownTypes.reduce((sum, t) => sum + row[t.key], 0);

  return (
    <Card aria-label="Traffic by page type" padding="md" className="flex flex-col gap-6">
      <CardHeader
        inset={false}
        title="Traffic by page type"
        addon={<SampleBadge />}
        actions={
          <>
            <Switch
              label='Exclude "Other"'
              labelAddon={
                <InfoTip
                  align="end"
                  content="Other covers pages we could not classify as collection, product or blog. Hiding it makes the three main page types easier to compare."
                />
              }
              checked={other === 'hide'}
              onCheckedChange={(hide) => setOther(hide ? 'hide' : 'show')}
            />
            <Tooltip content="Page type rules" align="end">
              <IconButton variant="outline" aria-label="Page type rules">
                <Settings2 size={16} aria-hidden />
              </IconButton>
            </Tooltip>
          </>
        }
      />
      <ChartLegend
        aria-label="Page types"
        className="gap-5 text-small"
        items={shownTypes.map((t) => ({
          key: t.key,
          label: t.label,
          color: typeColors[t.key].color,
          shape: 'square' as const,
        }))}
      />
      <div className="flex flex-col gap-[18px]">
        {trafficMix.map((row) => {
          const site = colorOf(row.name);
          return (
            <div
              key={row.name}
              className="grid grid-cols-[minmax(120px,160px)_minmax(0,1fr)_minmax(72px,96px)] items-center gap-5"
            >
              <SiteName name={row.name} color={site.color} you={site.you} className="text-body" />
              <StackedBar
                scale={1}
                showPercentages
                formatValue={(v) => `${formatNumber(v)} visits`}
                segments={shownTypes.map((t) => ({
                  key: t.key,
                  label: t.label,
                  value: row[t.key],
                  color: typeColors[t.key].color,
                  textColor: typeColors[t.key].text,
                }))}
              />
              <span className="text-right text-body tabular-nums">
                {formatCompact(totalOf(row))}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** One page type at a time: traffic, pages and traffic per page per site, then its 24-month trend. */
function PageTypePerformanceCard({ project }: { project: Project | null }) {
  const [type, setType] = useUrlState<PageType>('type', 'collection', pageTypeParam);
  const [metric, setMetric] = useUrlState<HistoryMetric>('metric', 'traffic', metricParam);
  const colorOf = useSiteColors(project);
  const typeLabel = pageTypes.find((t) => t.key === type)!.label;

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
    <Card aria-label="Page type performance">
      <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-5">
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-2.5">
            <h2 className="m-0 text-heading font-medium tracking-heading">Page type performance</h2>
            <SampleBadge />
          </span>
          <span className="text-small text-muted">
            Pick a page type to compare sites. The chart below follows this choice.
          </span>
        </div>
        <SegmentedControl
          aria-label="Page type"
          value={type}
          onValueChange={setType}
          options={pageTypes.map((t) => ({ value: t.key, label: t.label }))}
        />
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
            <TableHeaderCell align="right">Avg. traffic per page</TableHeaderCell>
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
            <h3 className="m-0 text-title font-semibold">
              {metricLabel}, {typeLabel.toLowerCase()} pages
            </h3>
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
          aria-label={`Monthly ${metricLabel.toLowerCase()} for ${typeLabel.toLowerCase()} pages, ${range}`}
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

import { useState } from 'react';
import { Link } from 'react-router';
import { Download, TrendingDown } from 'lucide-react';
import {
  Button,
  Callout,
  Card,
  ChartLegend,
  Delta,
  EmptyState,
  LineChart,
  PageHeader,
  SegmentedControl,
  SelectableStatTile,
  SplitBar,
  Well,
  chartPalette,
  formatCompact,
  formatDelta,
  formatNumber,
} from '@metamenu/ui';
import { useQuery } from '@tanstack/react-query';
import { isNotFound } from '../api/client';
import { projectQueries } from '../api/queries';
import type { Kpi, Overview } from '../api/types';
import type { Links } from '../app/paths';
import { useLinks, useProject, useProjectId } from '../app/project';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { axisFor, changeOver, niceTicks } from '../lib/chartAxis';
import { enumParam, stringParam, useUrlState } from '../lib/urlState';

const ranges = ['6m', '1y', '2y'] as const;
type Range = (typeof ranges)[number];
const rangeParam = enumParam(ranges);
const rangeLength: Record<Range, number> = { '6m': 6, '1y': 12, '2y': 24 };

/** The tile the chart shows when the URL doesn't pick one. */
const DEFAULT_METRIC = 'total_traffic';

const trafficSeries = [
  { key: 'organic', label: 'Organic', color: chartPalette.brand, area: true },
  { key: 'paid', label: 'Paid', color: chartPalette.slate },
] as const;

/** Where each callout's action goes: a site metric opens its tile's chart; the keyword screens live under
 * Categories for now. */
const calloutLink = (key: string, links: Links): string =>
  ({
    referring_domains_drop: `${links.overview()}?metric=referring_domains`,
    organic_keywords_drop: links.category(),
    keywords_vs_traffic: links.category(),
  })[key] ?? links.category();

const monthLabel = (iso: string, style: 'short' | 'long') =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    month: 'short',
    ...(style === 'long' && { year: 'numeric' }),
  });

/** Big numbers compact (55.7M), small ones exact (8,445). */
const formatValue = (v: number) => (Math.abs(v) >= 100_000 ? formatCompact(v) : formatNumber(v));

/** The chart's change over the range: percent, or points for 0-100 scores ("+2 pts since Dec 2024"). */
function rangeChange(kpi: Kpi, history: number[]): { text: string; value: number } | null {
  if (kpi.change_unit === 'points') {
    const first = history[0];
    const last = history[history.length - 1];
    if (first === undefined || last === undefined) return null;
    const d = last - first;
    return { text: `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)} pts`, value: d };
  }
  const pct = changeOver(history);
  return pct === null ? null : { text: formatDelta(pct), value: pct };
}

export function OverviewPage() {
  const overview = useQuery(projectQueries.overview(useProjectId()));
  const project = useProject();
  const links = useLinks();

  return (
    <>
      <PageHeader
        title="Overview"
        actions={
          <Button variant="primary">
            <Download size={16} aria-hidden />
            Export
          </Button>
        }
      />
      {overview.error && isNotFound(overview.error) ? (
        // No site_stats for the client yet (expected until the site data is loaded): say so, and point at the
        // screens that do have data.
        <EmptyState title="Site data isn't loaded yet" aria-label="No site data yet">
          <span className="flex flex-col items-center gap-4">
            <span>
              The overview needs the site's monthly traffic and keyword history, which isn't loaded for{' '}
              {project?.client.name ?? 'this site'} yet. Categories, subcategories and the action plan already
              have data.
            </span>
            <span className="flex flex-wrap justify-center gap-2">
              <Button asChild variant="primary">
                <Link to={links.categories()}>Open categories</Link>
              </Button>
              <Button asChild>
                <Link to={links.plan()}>Open the action plan</Link>
              </Button>
            </span>
          </span>
        </EmptyState>
      ) : overview.error ? (
        <QueryError
          title="Couldn't load the overview"
          error={overview.error}
          onRetry={() => void overview.refetch()}
        />
      ) : overview.data ? (
        <OverviewView data={overview.data} />
      ) : (
        <PageSkeleton label="Loading the overview" withHeader={false} />
      )}
    </>
  );
}

function KpiTile({
  kpi,
  split,
  months,
  selected,
  onSelect,
}: {
  kpi: Kpi;
  split: Overview['traffic_split'];
  months: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const missing = kpi.value === null;
  return (
    <SelectableStatTile
      label={kpi.label}
      value={missing ? '–' : formatValue(kpi.value!)}
      info={
        kpi.change
          ? `${kpi.info}. Change compared with ${monthLabel(kpi.change.compared_to, 'long')}.`
          : kpi.info
      }
      delta={
        kpi.change
          ? { value: formatDelta(kpi.change.percent), direction: kpi.change.direction }
          : undefined
      }
      sub={missing ? 'Not loaded yet' : undefined}
      hint={`View ${months}-month trend`}
      selectedHint="Showing in chart"
      selected={selected}
      onSelect={onSelect}
    >
      {kpi.split && split && (
        <SplitBar
          segments={[
            { key: 'organic', label: 'Organic', percent: split.organic, color: chartPalette.brand },
            { key: 'paid', label: 'Paid', percent: split.paid, color: chartPalette.silver },
          ]}
        />
      )}
    </SelectableStatTile>
  );
}

function OverviewView({ data }: { data: Overview }) {
  const links = useLinks();
  const [range, setRange] = useUrlState<Range>('range', '2y', rangeParam);
  const [metric, setMetric] = useUrlState('metric', DEFAULT_METRIC, stringParam);
  const [hidden, setHidden] = useState<string[]>([]);

  // An unknown ?metric= falls back to the first tile.
  const selected = data.kpis.find((k) => k.key === metric) ?? data.kpis[0]!;
  const n = Math.min(rangeLength[range], data.traffic.months.length);

  return (
    <>
      <Well aria-label="Site metrics" columns={4}>
        {data.kpis.map((k) => (
          <KpiTile
            key={k.key}
            kpi={k}
            split={data.traffic_split}
            months={n}
            selected={k.key === selected.key}
            onSelect={() => setMetric(k.key)}
          />
        ))}
      </Well>

      {data.callouts.length > 0 && (
        <section aria-label="Changes to watch" className="flex flex-col gap-2">
          {data.callouts.map((c) => (
            <Callout
              key={c.key}
              tone="warning"
              icon={<TrendingDown size={16} className="text-warning-icon" aria-hidden />}
              addon={
                <Button asChild variant="text">
                  <Link to={calloutLink(c.key, links)}>{c.action}</Link>
                </Button>
              }
            >
              {c.text}
            </Callout>
          ))}
        </section>
      )}

      <MetricChart
        data={data}
        kpi={selected}
        months={n}
        range={range}
        onRangeChange={setRange}
        hidden={hidden}
        onToggleSeries={(key) =>
          setHidden((h) => (h.includes(key) ? h.filter((k) => k !== key) : [...h, key]))
        }
      />
    </>
  );
}

/** The picked tile's monthly trend: Total traffic as organic + paid lines, the rest as one line. */
function MetricChart({
  data,
  kpi,
  months: n,
  range,
  onRangeChange,
  hidden,
  onToggleSeries,
}: {
  data: Overview;
  kpi: Kpi;
  months: number;
  range: Range;
  onRangeChange: (range: Range) => void;
  hidden: string[];
  onToggleSeries: (key: string) => void;
}) {
  const months = data.traffic.months.slice(-n);
  const history = kpi.history?.slice(-n) ?? null;
  // Total traffic charts organic and paid when the source splits it; every other tile (and Total traffic
  // without a split) charts its own history as one line.
  const { organic, paid } = data.traffic;
  const split = kpi.split && organic && paid ? { organic, paid } : null;

  const series = split
    ? trafficSeries
        .filter((s) => !hidden.includes(s.key))
        .map((s) => ({ ...s, data: split[s.key].slice(-n) }))
    : history
      ? [{ key: kpi.key, label: kpi.label, color: chartPalette.brand, area: true, data: history }]
      : [];
  const yTicks = split
    ? niceTicks(Math.max(0, ...series.flatMap((s) => s.data)))
    : axisFor(history ?? []);
  const change = history ? rangeChange(kpi, history) : null;
  const first = months[0];
  const formatTick = (v: number) => (v ? formatCompact(v) : '0');

  return (
    <Card aria-label="Trend" padding="md" className="flex flex-col gap-6 pb-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2.5">
          <h2 className="m-0 text-title font-semibold text-ink">{kpi.label}</h2>
          <span className="flex flex-wrap items-baseline gap-2.5">
            <span className="text-[26px] leading-none font-medium tracking-metric tabular-nums">
              {kpi.value === null ? '–' : formatValue(kpi.value)}
            </span>
            {change !== null && first && (
              <Delta
                value={`${change.text} since ${monthLabel(first, 'long')}`}
                direction={change.value > 0 ? 'up' : change.value < 0 ? 'down' : 'flat'}
              />
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {split && (
            <ChartLegend
              aria-label="Series"
              items={[...trafficSeries]}
              hiddenKeys={hidden}
              onToggle={onToggleSeries}
            />
          )}
          <SegmentedControl
            aria-label="Range"
            value={range}
            onValueChange={onRangeChange}
            options={[
              { value: '6m', label: '6M' },
              { value: '1y', label: '1Y' },
              { value: '2y', label: '2Y' },
            ]}
          />
        </div>
      </div>
      {split || history ? (
        <LineChart
          aria-label={`Monthly ${kpi.label.toLowerCase()} for ${data.site.domain_name}${
            first ? `, ${monthLabel(first, 'long')} to ${monthLabel(months[n - 1]!, 'long')}` : ''
          }`}
          series={series}
          labels={months.map((m) => monthLabel(m, 'long'))}
          tickLabels={months.map((m) => monthLabel(m, n >= 24 ? 'long' : 'short'))}
          xTickStep={n >= 24 ? 4 : n >= 12 ? 2 : 1}
          yMax={yTicks[0]!}
          yMin={yTicks[yTicks.length - 1]!}
          yTicks={yTicks}
          formatValue={formatValue}
          formatTick={formatTick}
        />
      ) : (
        <EmptyState variant="inline" title="History not available" className="h-[288px]">
          We don&apos;t have monthly data for {kpi.label.toLowerCase()} yet, so no trend is drawn.
        </EmptyState>
      )}
    </Card>
  );
}

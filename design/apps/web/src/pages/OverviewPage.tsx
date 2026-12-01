import { useState } from 'react';
import { Link } from 'react-router';
import { Download, TrendingDown } from 'lucide-react';
import {
  Button,
  Callout,
  Card,
  ChartLegend,
  LineChart,
  PageHeader,
  SegmentedControl,
  SourceFooter,
  SplitBar,
  StatTile,
  Well,
  chartPalette,
  formatCompact,
  formatDelta,
  formatNumber,
} from '@metamenu/ui';
import { useQuery } from '@tanstack/react-query';
import { projectQueries } from '../api/queries';
import type { Kpi, Overview } from '../api/types';
import type { Links } from '../app/paths';
import { useLinks, useProjectId } from '../app/project';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { enumParam, useUrlState } from '../lib/urlState';

const ranges = ['6m', '1y', '2y'] as const;
type Range = (typeof ranges)[number];
const rangeParam = enumParam(ranges);
const rangeLength: Record<Range, number> = { '6m': 6, '1y': 12, '2y': 24 };

const seriesDefs = [
  { key: 'organic', label: 'Organic', color: chartPalette.brand, area: true },
  { key: 'paid', label: 'Paid', color: chartPalette.slate },
] as const;

/** Where each callout's action goes. The keyword screens live under Categories for now. */
const calloutLink = (key: string, links: Links): string =>
  ({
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

/** A y axis with three equal, round steps above zero, e.g. [150M, 100M, 50M, 0]. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [3, 2, 1, 0];
  const raw = max / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((f) => f * mag).find((s) => s >= raw)!;
  return [step * 3, step * 2, step, 0];
}

export function OverviewPage() {
  const overview = useQuery(projectQueries.overview(useProjectId()));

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
      {overview.error ? (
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

function KpiTile({ kpi, split }: { kpi: Kpi; split: Overview['traffic_split'] }) {
  const missing = kpi.value === null;
  return (
    <StatTile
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
    >
      {kpi.split && split && (
        <SplitBar
          segments={[
            { key: 'organic', label: 'Organic', percent: split.organic, color: chartPalette.brand },
            { key: 'paid', label: 'Paid', percent: split.paid, color: chartPalette.silver },
          ]}
        />
      )}
    </StatTile>
  );
}

function OverviewView({ data }: { data: Overview }) {
  const links = useLinks();
  const [range, setRange] = useUrlState<Range>('range', '2y', rangeParam);
  const [hidden, setHidden] = useState<string[]>([]);

  const n = Math.min(rangeLength[range], data.traffic.months.length);
  const months = data.traffic.months.slice(-n);
  const series = seriesDefs
    .filter((s) => !hidden.includes(s.key))
    .map((s) => ({ ...s, data: data.traffic[s.key].slice(-n) }));
  const yTicks = niceTicks(Math.max(0, ...series.flatMap((s) => s.data)));

  return (
    <>
      <Well aria-label="Site metrics" columns={4}>
        {data.kpis.map((k) => (
          <KpiTile key={k.key} kpi={k} split={data.traffic_split} />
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

      <Card padding="md" className="flex flex-col gap-6 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ChartLegend
            aria-label="Series"
            items={[...seriesDefs]}
            hiddenKeys={hidden}
            onToggle={(key) =>
              setHidden((h) => (h.includes(key) ? h.filter((k) => k !== key) : [...h, key]))
            }
          />
          <SegmentedControl
            aria-label="Range"
            value={range}
            onValueChange={setRange}
            options={[
              { value: '6m', label: '6M' },
              { value: '1y', label: '1Y' },
              { value: '2y', label: '2Y' },
            ]}
          />
        </div>
        <LineChart
          aria-label={`Monthly organic and paid traffic for ${data.site.domain_name}`}
          series={series}
          labels={months.map((m) => monthLabel(m, 'long'))}
          tickLabels={months.map((m) => monthLabel(m, n >= 24 ? 'long' : 'short'))}
          xTickStep={n >= 24 ? 4 : n >= 12 ? 2 : 1}
          yMax={yTicks[0]!}
          yTicks={yTicks}
          formatValue={(v) => formatCompact(v)}
          formatTick={(v) => (v ? formatCompact(v) : '0')}
        />
      </Card>

      <SourceFooter>
        {data.source}, {monthLabel(data.month, 'long')}. Paid traffic and paid keywords are patchy
        in this source: treat them as rough.
      </SourceFooter>
    </>
  );
}

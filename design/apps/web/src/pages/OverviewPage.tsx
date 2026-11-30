import { useState } from 'react';
import { Download, TrendingUp } from 'lucide-react';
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
} from '@metamenu/ui';
import { callouts, kpis, trafficMonths, trafficSeries, trafficSplit } from '../mocks/overview';
import { project } from '../mocks/project';

type Range = '6m' | '1y' | '2y';
const rangeLength: Record<Range, number> = { '6m': 6, '1y': 12, '2y': 24 };

const seriesDefs = [
  { key: 'organic', label: 'Organic', color: chartPalette.brand, area: true },
  { key: 'paid', label: 'Paid', color: chartPalette.slate },
] as const;

export function OverviewPage() {
  const [range, setRange] = useState<Range>('2y');
  const [hidden, setHidden] = useState<string[]>([]);

  const n = rangeLength[range];
  const months = trafficMonths.slice(-n);
  const series = seriesDefs
    .filter((s) => !hidden.includes(s.key))
    .map((s) => ({ ...s, data: trafficSeries[s.key].slice(-n) }));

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

      <Well aria-label="Site metrics" columns={4}>
        {kpis.map((k) => (
          <StatTile key={k.label} label={k.label} value={k.value} info={k.info} delta={k.change}>
            {k.split && (
              <SplitBar
                segments={[
                  { key: 'organic', label: 'Organic', percent: trafficSplit.organic, color: chartPalette.brand },
                  { key: 'paid', label: 'Paid', percent: trafficSplit.paid, color: chartPalette.silver },
                ]}
              />
            )}
          </StatTile>
        ))}
      </Well>

      <section aria-label="Changes to watch" className="flex flex-col gap-2">
        {callouts.map((c) => (
          <Callout
            key={c.text}
            tone="warning"
            icon={<TrendingUp size={16} className="text-warning-icon" aria-hidden />}
            addon={
              <Button asChild variant="text">
                <a href="#">{c.action}</a>
              </Button>
            }
          >
            {c.text}
          </Callout>
        ))}
      </section>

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
          aria-label={`Monthly organic and paid traffic for ${project.domain}`}
          series={series}
          labels={months.map((m) => m.long)}
          tickLabels={months.map((m) => (n === 24 ? m.long : m.short))}
          xTickStep={n === 24 ? 4 : n === 12 ? 2 : 1}
          yMax={450}
          yTicks={[450, 300, 150, 0]}
          formatValue={(v) => `${v.toFixed(1)}K`}
          formatTick={(v) => (v ? `${v}K` : '0')}
        />
      </Card>

      <SourceFooter>Source: {project.source}</SourceFooter>
    </>
  );
}

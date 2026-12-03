import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { LineChart } from './LineChart';
import { ChartLegend } from './ChartLegend';
import { BarTrack, ComparisonBars, ProgressBar, SplitBar, StackedBar } from './Bars';
import { QuadrantChart } from './QuadrantChart';
import { chartPalette } from './palette';
import { formatCompact } from '../../lib/format';

const meta: Meta = {
  title: 'Charts/Charts',
  component: LineChart,
  subcomponents: { ChartLegend, ComparisonBars, StackedBar, ProgressBar, SplitBar, BarTrack },
};
export default meta;

const months = ['Dec 2025', 'Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026'];
const organic = [363, 368, 365, 361, 367, 372, 370, 374, 379, 383, 380, 386];
const paid = [61, 63, 64, 60, 62, 66, 63, 61, 64, 68, 66, 65];

export const Line: StoryObj = {
  render: function Render() {
    const [hidden, setHidden] = useState<string[]>([]);
    const series = [
      { key: 'organic', label: 'Organic', data: organic, color: chartPalette.brand, area: true },
      { key: 'paid', label: 'Paid', data: paid, color: chartPalette.slate },
    ];
    return (
      <div className="flex flex-col gap-6">
        <ChartLegend
          items={series}
          hiddenKeys={hidden}
          onToggle={(key) => setHidden((h) => (h.includes(key) ? h.filter((k) => k !== key) : [...h, key]))}
        />
        <LineChart
          aria-label="Monthly organic and paid traffic"
          series={series.filter((s) => !hidden.includes(s.key))}
          labels={months}
          tickLabels={months.map((m) => m.slice(0, 3))}
          xTickStep={2}
          yMax={450}
          yTicks={[450, 300, 150, 0]}
          formatValue={(v) => `${v.toFixed(1)}K`}
          formatTick={(v) => (v ? `${v}K` : '0')}
        />
      </div>
    );
  },
};

export const MultiSeries: StoryObj = {
  render: function Render() {
    const series = [
      { key: 'aj', label: 'AJ Madison', data: [33.1, 34, 32.4, 33.8, 35.2, 34.9, 36.1, 37, 36.2, 37.4, 38.9, 38.4], color: chartPalette.brand, width: 2.25 },
      { key: 'hd', label: 'Home Depot', data: [108, 112, 104, 110, 115, 113, 117, 120, 116, 119, 122, 118], color: chartPalette.slate },
      { key: 'lowes', label: "Lowe's", data: [76, 79, 74, 77, 80, 78, 81, 83, 80, 82, 84, 81], color: chartPalette.silver },
      { key: 'abt', label: 'Abt', data: [19, 20, 18.5, 19.4, 20.1, 19.8, 20.6, 21, 20.3, 21.2, 21.8, 21.4], color: chartPalette.stone, dashed: true },
    ];
    return (
      <div className="flex flex-col gap-5">
        <ChartLegend items={series} />
        <LineChart
          aria-label="Organic traffic, last 12 months"
          series={series}
          labels={months}
          tickLabels={months.map((m) => m.slice(0, 3))}
          xTickStep={4}
          height={200}
          yMax={130}
          yTicks={[120, 80, 40, 0]}
          sortTooltip
          formatValue={(v) => `${v.toFixed(1)}K`}
          formatTick={(v) => (v ? `${v}K` : '0')}
        />
      </div>
    );
  },
};

export const Bars: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-3 gap-9">
        <ComparisonBars
          title="Organic traffic"
          rows={[
            { label: 'AJ Madison', value: 38.4, display: '38.4K', highlight: true },
            { label: 'Home Depot', value: 118, display: '118.0K' },
            { label: "Lowe's", value: 81, display: '81.0K' },
            { label: 'Abt', value: 21.4, display: '21.4K' },
          ]}
        />
        <ComparisonBars
          title="Traffic per page"
          info="Monthly organic traffic divided by ranking pages"
          rows={[
            { label: 'AJ Madison', value: 123, display: '123', highlight: true },
            { label: 'Home Depot', value: 95, display: '95' },
          ]}
        />
      </div>
      <div className="flex w-64 flex-col gap-3">
        <BarTrack value={60} max={100} />
        <BarTrack value={35} max={100} tone="muted" size="sm" align="end" />
      </div>
      <div className="flex flex-col gap-3">
        {[
          ['The Home Depot', [8.8, 27.5, 4.6], 1],
          ['AJ Madison', [286.7, 18.7, 6.3], 0.01],
        ].map(([name, values, scale]) => (
          <div key={name as string} className="grid grid-cols-[160px_1fr_80px] items-center gap-5">
            <span className="text-body">{name as string}</span>
            <StackedBar
              scale={scale as number}
              formatValue={(v) => formatCompact(v * 1e6)}
              segments={[
                { key: 'c', label: 'Collection', value: (values as number[])[1]!, color: chartPalette.brand, textColor: 'var(--color-on-brand)' },
                { key: 'p', label: 'Product', value: (values as number[])[0]!, color: chartPalette.ink, textColor: 'var(--color-on-brand)' },
                { key: 'b', label: 'Blog', value: (values as number[])[2]!, color: 'var(--color-chart-4)', textColor: 'var(--color-ink)' },
              ]}
            />
            <span className="text-right text-body tabular-nums">40.9M</span>
          </div>
        ))}
      </div>
      <ProgressBar
        segments={[
          { key: 'done', label: 'Done', value: 1, color: chartPalette.success },
          { key: 'prog', label: 'In progress', value: 2, color: chartPalette.info },
          { key: 'todo', label: 'To do', value: 5, color: chartPalette.track },
        ]}
      />
      <div className="w-64">
        <SplitBar
          segments={[
            { key: 'o', label: 'Organic', percent: 85, color: chartPalette.brand },
            { key: 'p', label: 'Paid', percent: 15, color: chartPalette.silver },
          ]}
        />
      </div>
    </div>
  ),
};

export const Quadrant: StoryObj = {
  render: () => {
    const categories: Array<[string, number, number, string]> = [
      // name, client traffic, competitor traffic, colour
      ['Diapering', 32101, 58953, 'var(--color-danger-solid)'],
      ['Car seats', 38151, 30453, 'var(--color-success-solid)'],
      ['Baby formula', 9749, 16460, 'var(--color-warning-icon)'],
      ['High chairs', 3773, 4493, 'var(--color-chart-2)'],
      ['Strollers', 35117, 16388, 'var(--color-success-solid)'],
    ];
    return (
      <QuadrantChart
        aria-label="Categories by client share and combined traffic"
        points={categories.map(([name, you, them, color]) => ({
          key: name,
          label: name,
          x: you / (you + them),
          y: you + them,
          radius: 7 + Math.sqrt(Math.max(0, them - you)) / 14,
          color,
          title: name,
          showLabel: true,
        }))}
        yMax={100000}
        yTicks={[100000, 75000, 50000, 25000, 0]}
        formatY={(v) => (v ? formatCompact(v) : '0')}
        xTicks={[0, 0.25, 0.5, 0.75, 1]}
        formatX={(v) => `${Math.round(v * 100)}%`}
        xDivider={0.5}
        yDivider={25000}
        quadrants={{
          topLeft: { title: 'Grow here', text: 'Big market, low share' },
          topRight: { title: 'Protect the lead', text: 'Big market, strong share' },
          bottomLeft: { title: 'Low return', text: 'Small market, low share' },
          bottomRight: { title: 'Hold steady', text: 'Small market, strong share' },
        }}
      />
    );
  },
};

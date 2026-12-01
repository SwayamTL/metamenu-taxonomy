import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { InfoTip } from '../../primitives/Tooltip';
import type { ChartColor } from './palette';

/* ------------------------------------------------------------------ BarTrack */

const fillTone = {
  brand: 'bg-brand',
  neutral: 'bg-chart-bar',
  muted: 'bg-chart-bar-muted',
} as const;

export interface BarTrackProps {
  value: number;
  max: number;
  tone?: keyof typeof fillTone;
  /** Fill colour, e.g. a site's `siteColor(i)`. Overrides `tone`. */
  color?: ChartColor;
  /** `end` grows the bar from the right (used for gaps in right-aligned columns). */
  align?: 'start' | 'end';
  size?: 'sm' | 'md';
  className?: string;
}

/** Single horizontal bar on a grey track (`.track` / `.fill`). Decorative: show the value as text too. */
export function BarTrack({
  value,
  max,
  tone = 'brand',
  color,
  align = 'start',
  size = 'md',
  className,
}: BarTrackProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (Math.abs(value) / max) * 100)) : 0;
  return (
    <span
      aria-hidden
      className={cn(
        'flex overflow-hidden rounded-full bg-track',
        size === 'md' ? 'h-2' : 'h-[5px]',
        align === 'end' && 'justify-end',
        className,
      )}
    >
      <span
        className={cn('block h-full rounded-full', !color && fillTone[tone])}
        style={{ width: `${pct}%`, ...(color && { backgroundColor: color }) }}
      />
    </span>
  );
}

/* ----------------------------------------------------------- ComparisonBars */

export interface ComparisonRow {
  label: string;
  value: number;
  /** Formatted value shown at the end of the row. */
  display: string;
  /** Your own site: bold text (and a brand bar unless `color` is set). */
  highlight?: boolean;
  /** Bar colour, e.g. the site's `siteColor(i)`. Defaults to brand for `highlight`, else grey. */
  color?: ChartColor;
}

export interface ComparisonBarsProps {
  title: ReactNode;
  info?: string;
  rows: ComparisonRow[];
  /** Defaults to the largest value. */
  max?: number;
  className?: string;
}

/** Titled list of name / bar / value rows comparing sites on one metric. */
export function ComparisonBars({ title, info, rows, max, className }: ComparisonBarsProps) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 0);
  return (
    <div className={cn('flex min-w-0 flex-col gap-3.5', className)}>
      <span className="inline-flex items-center gap-1.5 text-small font-semibold text-ink-2">
        {title}
        {info && <InfoTip content={info} />}
      </span>
      <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
        {rows.map((row) => (
          <li
            key={row.label}
            className="grid grid-cols-[84px_minmax(0,1fr)_52px] items-center gap-3 text-small"
          >
            <span
              className={cn('truncate', row.highlight ? 'font-medium text-ink' : 'text-ink-4')}
              title={row.label}
            >
              {row.label}
            </span>
            <BarTrack
              value={row.value}
              max={top}
              tone={row.highlight ? 'brand' : 'neutral'}
              color={row.color}
            />
            <span
              className={cn(
                'text-right tabular-nums',
                row.highlight ? 'font-medium' : 'text-ink-3',
              )}
            >
              {row.display}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- StackedBar */

export interface StackSegment {
  key: string;
  label: string;
  value: number;
  color: ChartColor;
  /** Text colour for the in-bar percentage label. */
  textColor?: ChartColor;
}

export interface StackedBarProps {
  segments: StackSegment[];
  /** Share of the row width the bar occupies (0–1), for absolute comparisons across rows. */
  scale?: number;
  /** Print percentages inside segments wide enough to hold them. */
  showPercentages?: boolean;
  /** Smallest segment (in %) that gets a printed label. */
  minLabelPercent?: number;
  formatValue?: (value: number) => string;
  className?: string;
}

/** Horizontal stacked bar, e.g. traffic split by page type. */
export function StackedBar({
  segments,
  scale = 1,
  showPercentages = true,
  minLabelPercent = 9,
  formatValue = (v) => v.toLocaleString('en-US'),
  className,
}: StackedBarProps) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const summary = segments
    .map((s) => `${s.label} ${total ? ((s.value / total) * 100).toFixed(1) : 0}%`)
    .join(', ');
  return (
    <span
      role="img"
      aria-label={summary}
      className={cn('flex h-7 min-w-1.5 gap-0.5 overflow-hidden rounded-sm bg-well', className)}
      style={{ width: `${Math.max(scale, 0.006) * 100}%` }}
    >
      {segments.map((s) => {
        const pct = total ? (s.value / total) * 100 : 0;
        if (pct <= 0) return null;
        return (
          <span
            key={s.key}
            title={`${s.label}: ${formatValue(s.value)} (${pct.toFixed(1)}%)`}
            className="flex h-full items-center justify-center overflow-hidden text-caption whitespace-nowrap tabular-nums"
            style={{ width: `${pct}%`, background: s.color, color: s.textColor }}
          >
            {showPercentages && pct >= minLabelPercent ? `${Math.round(pct)}%` : ''}
          </span>
        );
      })}
    </span>
  );
}

/* -------------------------------------------------------------- ProgressBar */

export interface ProgressSegment {
  key: string;
  label: string;
  value: number;
  color: ChartColor;
}

export interface ProgressBarProps {
  segments: ProgressSegment[];
  className?: string;
}

/** Segmented progress (done / in progress / to do), each part a separate rounded block. */
export function ProgressBar({ segments, className }: ProgressBarProps) {
  const label = segments.map((s) => `${s.label}: ${s.value}`).join(', ');
  return (
    <span role="img" aria-label={label} className={cn('flex h-2.5 gap-[3px]', className)}>
      {segments
        .filter((s) => s.value > 0)
        .map((s) => (
          <span
            key={s.key}
            className="rounded-[3px]"
            style={{ flex: `${s.value} 1 0`, background: s.color }}
          />
        ))}
    </span>
  );
}

/* ----------------------------------------------------------------- SplitBar */

export interface SplitBarProps {
  segments: Array<{ key: string; label: string; percent: number; color: ChartColor }>;
  className?: string;
}

/** Thin two-part bar with labels underneath, e.g. Organic 85% / Paid 15%. */
export function SplitBar({ segments, className }: SplitBarProps) {
  return (
    <span className={cn('flex flex-col gap-2', className)}>
      <span aria-hidden className="flex h-1 overflow-hidden rounded-full bg-track">
        {segments.map((s) => (
          <span key={s.key} style={{ width: `${s.percent}%`, background: s.color }} />
        ))}
      </span>
      <span className="flex justify-between text-caption text-muted tabular-nums">
        {segments.map((s) => (
          <span key={s.key}>
            {s.label} {Math.round(s.percent)}%
          </span>
        ))}
      </span>
    </span>
  );
}

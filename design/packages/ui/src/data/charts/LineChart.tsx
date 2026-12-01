import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { scaleLinear } from 'd3-scale';
import { curveMonotoneX, line } from 'd3-shape';
import { cn } from '../../lib/cn';
import type { ChartColor } from './palette';

export interface LineSeries {
  key: string;
  label: string;
  data: number[];
  color: ChartColor;
  dashed?: boolean;
  /** Fill a soft gradient under the line (the primary series). */
  area?: boolean;
  /** Stroke width in px. Defaults to 2.25 for area series, 1.5 otherwise. */
  width?: number;
}

export interface LineChartProps {
  series: LineSeries[];
  /** Full label per data point, shown in the hover card, e.g. "Nov 2026". */
  labels: string[];
  /** Short label per data point for the x axis; defaults to `labels`. */
  tickLabels?: string[];
  /** Show every Nth x label (first and last are always shown). */
  xTickStep?: number;
  yMax: number;
  /** Bottom of the y axis. Defaults to 0; raise it for metrics that never get near 0. */
  yMin?: number;
  /** Values for horizontal grid lines and y labels, e.g. [450, 300, 150, 0]. */
  yTicks: number[];
  formatValue: (value: number) => string;
  formatTick?: (value: number) => string;
  height?: number;
  /** Sort hover rows by value, largest first. */
  sortTooltip?: boolean;
  'aria-label': string;
  className?: string;
}

const VIEW_W = 1000;
const PAD = 12;

/**
 * Smooth multi-series line chart with hover and keyboard inspection.
 * Ported from the Overview and Category boards. Uses a monotone curve, so the line never
 * overshoots the data (no dips below zero after a sharp drop).
 */
export function LineChart({
  series,
  labels,
  tickLabels,
  xTickStep = 1,
  yMax,
  yMin = 0,
  yTicks,
  formatValue,
  formatTick = formatValue,
  height = 260,
  sortTooltip,
  className,
  ...props
}: LineChartProps) {
  const gradientId = useId();
  const [active, setActive] = useState<number | null>(null);
  const n = labels.length;

  const y = useMemo(
    () =>
      scaleLinear()
        .domain([yMin, yMax])
        .range([height - PAD, PAD]),
    [yMin, yMax, height],
  );
  const x = (i: number) => (n <= 1 ? 0 : (i * VIEW_W) / (n - 1));
  const xPct = (i: number) => (x(i) / VIEW_W) * 100;
  const yPct = (v: number) => (y(v) / height) * 100;

  const paths = useMemo(() => {
    const gen = line<number>()
      .x((_, i) => (n <= 1 ? 0 : (i * VIEW_W) / (n - 1)))
      .y((v) => y(v))
      // Monotone: smooth, but never bends past the data (a cardinal curve dips below zero after a sharp drop).
      .curve(curveMonotoneX);
    return series.map((s) => {
      const d = gen(s.data) ?? '';
      return {
        ...s,
        d,
        areaD: s.area ? `${d} L${VIEW_W} ${height - PAD} L0 ${height - PAD} Z` : null,
      };
    });
  }, [series, y, n, height]);

  const xTicks = useMemo(() => {
    const names = tickLabels ?? labels;
    const idx: number[] = [];
    for (let i = 0; i < n; i += xTickStep) idx.push(i);
    if (idx[idx.length - 1] !== n - 1) {
      // Always end on the last point; drop the tick before it if the two would collide.
      if (idx.length > 1 && n - 1 - idx[idx.length - 1]! < xTickStep * 0.6) idx.pop();
      idx.push(n - 1);
    }
    return idx.map((i) => ({ i, label: names[i] ?? '' }));
  }, [labels, tickLabels, n, xTickStep]);

  const rows =
    active === null
      ? []
      : series
          .map((s) => ({ s, v: s.data[active] ?? 0 }))
          .sort((a, b) => (sortTooltip ? b.v - a.v : 0));

  const onKeyDown = (event: KeyboardEvent) => {
    const keys: Record<string, () => number | null> = {
      ArrowRight: () => Math.min((active ?? -1) + 1, n - 1),
      ArrowLeft: () => Math.max((active ?? n) - 1, 0),
      Home: () => 0,
      End: () => n - 1,
      Escape: () => null,
    };
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    setActive(next());
  };

  const half = n > 1 ? 100 / (n - 1) / 2 : 50;
  const activePct = active === null ? 0 : xPct(active);

  return (
    <figure className={cn('m-0 flex gap-3', className)}>
      <div
        aria-hidden
        className="relative w-10 shrink-0 text-caption text-muted"
        style={{ height }}
      >
        {yTicks.map((v) => (
          <span
            key={v}
            className="absolute right-0 -translate-y-1/2 tabular-nums"
            style={{ top: `${yPct(v)}%` }}
          >
            {formatTick(v)}
          </span>
        ))}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div
          role="group"
          aria-label={`${props['aria-label']}. Use left and right arrow keys to read values.`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          onMouseLeave={() => setActive(null)}
          className="relative rounded-xs"
          style={{ height }}
        >
          <svg
            width="100%"
            height={height}
            viewBox={`0 0 ${VIEW_W} ${height}`}
            preserveAspectRatio="none"
            aria-hidden
            className="block overflow-visible"
          >
            <defs>
              {paths
                .filter((p) => p.area)
                .map((p) => (
                  <linearGradient
                    key={p.key}
                    id={`${gradientId}-${p.key}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" style={{ stopColor: p.color, stopOpacity: 0.14 }} />
                    <stop offset="100%" style={{ stopColor: p.color, stopOpacity: 0 }} />
                  </linearGradient>
                ))}
            </defs>
            {yTicks
              .filter((v) => v !== 0)
              .map((v) => (
                <line
                  key={v}
                  x1={0}
                  x2={VIEW_W}
                  y1={y(v)}
                  y2={y(v)}
                  stroke="var(--color-chart-grid)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            <line
              x1={0}
              x2={VIEW_W}
              y1={height - PAD}
              y2={height - PAD}
              stroke="var(--color-chart-axis)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            {paths.map(
              (p) =>
                p.areaD && (
                  <path key={`${p.key}-area`} d={p.areaD} fill={`url(#${gradientId}-${p.key})`} />
                ),
            )}
            {/* Draw the primary (area) series last so it sits on top. */}
            {[...paths]
              .sort((a, b) => Number(!!a.area) - Number(!!b.area))
              .map((p) => (
                <path
                  key={p.key}
                  d={p.d}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={p.width ?? (p.area ? 2.25 : 1.5)}
                  strokeDasharray={p.dashed ? '5 4' : undefined}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
          </svg>

          {active !== null && (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute top-0 bottom-3 w-px bg-line-strong"
                style={{ left: `${activePct}%` }}
              />
              {series.map((s) => (
                <span
                  key={s.key}
                  aria-hidden
                  className="pointer-events-none absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface"
                  style={{
                    left: `${activePct}%`,
                    top: `${yPct(s.data[active] ?? 0)}%`,
                    borderColor: s.color,
                  }}
                />
              ))}
              <div
                className="pointer-events-none absolute top-2 z-10 flex min-w-40 flex-col gap-2 rounded-lg border border-line-soft bg-surface px-3.5 py-3 shadow-pop"
                style={
                  activePct > 60
                    ? { right: `${100 - activePct + 2}%` }
                    : { left: `${activePct + 2}%` }
                }
              >
                <span className="text-caption text-muted">{labels[active]}</span>
                {rows.map(({ s, v }) => (
                  <span key={s.key} className="flex items-center justify-between gap-5 text-small">
                    <span className="inline-flex items-center gap-2 text-ink-3">
                      <span
                        className="size-2 rounded-full"
                        style={{ background: s.color }}
                        aria-hidden
                      />
                      {s.label}
                    </span>
                    <span className="font-medium text-ink tabular-nums">{formatValue(v)}</span>
                  </span>
                ))}
              </div>
            </>
          )}

          <div
            aria-hidden
            className="absolute inset-y-0 flex"
            style={{ left: `${-half}%`, width: `${100 + 2 * half}%` }}
          >
            {labels.map((label, i) => (
              <div key={label} className="h-full flex-1" onMouseEnter={() => setActive(i)} />
            ))}
          </div>

          <span className="sr-only" aria-live="polite">
            {active !== null &&
              `${labels[active]}: ${rows.map(({ s, v }) => `${s.label} ${formatValue(v)}`).join(', ')}`}
          </span>
        </div>

        <div aria-hidden className="relative h-4 text-caption text-muted">
          {xTicks.map(({ i, label }, k) => (
            <span
              key={i}
              className="absolute whitespace-nowrap"
              style={
                k === 0
                  ? { left: 0 }
                  : i === n - 1
                    ? { right: 0 }
                    : { left: `${xPct(i)}%`, transform: 'translateX(-50%)' }
              }
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Screen readers get the full data as a table. */}
      <table className="sr-only">
        <caption>{props['aria-label']}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, i) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {series.map((s) => (
                <td key={s.key}>{formatValue(s.data[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

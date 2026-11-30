import { cn } from '../../lib/cn';
import type { ChartColor } from './palette';

export interface LegendItem {
  key: string;
  label: string;
  color: ChartColor;
  dashed?: boolean;
  /** `line` for line charts, `square` for bars. */
  shape?: 'line' | 'square';
}

export interface ChartLegendProps {
  items: LegendItem[];
  /** Makes each item a toggle button. */
  onToggle?: (key: string) => void;
  /** Keys currently hidden (only used with `onToggle`). */
  hiddenKeys?: string[];
  'aria-label'?: string;
  className?: string;
}

function Swatch({ item }: { item: LegendItem }) {
  if (item.shape === 'square') {
    return <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: item.color }} />;
  }
  return (
    <span
      aria-hidden
      className="h-0 w-3.5 border-t-2"
      style={{ borderColor: item.color, borderStyle: item.dashed ? 'dashed' : 'solid' }}
    />
  );
}

/** Series key for a chart. With `onToggle`, items become show/hide pills. */
export function ChartLegend({
  items,
  onToggle,
  hiddenKeys = [],
  className,
  ...props
}: ChartLegendProps) {
  if (onToggle) {
    return (
      <div
        role="group"
        aria-label={props['aria-label'] ?? 'Series'}
        className={cn('flex flex-wrap gap-2', className)}
      >
        {items.map((item) => {
          const on = !hiddenKeys.includes(item.key);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(item.key)}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center gap-2 rounded-full px-3 text-small transition-[opacity,background-color]',
                on
                  ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--color-line)]'
                  : 'bg-transparent text-muted opacity-70 shadow-[0_0_0_1px_var(--color-line-faint)]',
              )}
            >
              <Swatch item={item} />
              {item.label}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <ul
      aria-label={props['aria-label']}
      className={cn('m-0 flex list-none flex-wrap gap-3.5 p-0 text-caption text-ink-4', className)}
    >
      {items.map((item) => (
        <li key={item.key} className="inline-flex items-center gap-1.5">
          <Swatch item={item} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

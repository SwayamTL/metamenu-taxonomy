import type { ReactNode } from 'react';
import { ChartLine } from 'lucide-react';
import { cn } from '../lib/cn';
import { InfoTip } from '../primitives/Tooltip';
import { StatTile, type StatTileProps } from './StatTile';

export interface SelectableStatTileProps extends Omit<
  StatTileProps,
  'bare' | 'size' | 'info' | 'className'
> {
  selected: boolean;
  onSelect: () => void;
  /** Explains the metric. Sits outside the button (a button can't hold another button). */
  info?: string;
  /** Shown on hover and focus, e.g. "View 24-month trend". */
  hint?: ReactNode;
  /** Shown while selected, e.g. "Showing in chart". */
  selectedHint?: ReactNode;
  className?: string;
}

/**
 * A metric tile that picks what a chart shows (Overview `.kpi`). A toggle button with
 * `aria-pressed`; the selected tile gets a brand border and keeps its hint visible.
 */
export function SelectableStatTile({
  selected,
  onSelect,
  info,
  hint = 'View trend',
  selectedHint = 'Showing in chart',
  children,
  className,
  ...stat
}: SelectableStatTileProps) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          'group box-border flex h-full w-full cursor-pointer flex-col rounded-xl border border-line-soft bg-surface text-left shadow-tile',
          'transition-[border-color,box-shadow,background-color] hover:border-chart-bar',
          'aria-pressed:border-brand aria-pressed:bg-brand-wash aria-pressed:shadow-[0_0_0_1px_var(--color-brand),var(--shadow-tile-active)]',
        )}
      >
        <StatTile bare size="md" className="h-full [&>span:first-child]:pr-7" {...stat}>
          {children}
          <span
            className={cn(
              'mt-auto inline-flex items-center gap-1.5 text-caption text-muted opacity-0 transition-opacity',
              'group-hover:opacity-100 group-focus-visible:opacity-100',
              'group-aria-pressed:font-medium group-aria-pressed:text-brand group-aria-pressed:opacity-100',
            )}
          >
            <ChartLine size={14} aria-hidden />
            {selected ? selectedHint : hint}
          </span>
        </StatTile>
      </button>
      {info && (
        <span className="absolute top-[21px] right-5">
          <InfoTip content={info} align="end" />
        </span>
      )}
    </div>
  );
}

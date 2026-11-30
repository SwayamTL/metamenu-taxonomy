import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { InfoTip } from '../primitives/Tooltip';
import { Tile } from '../layout/Card';

export interface DeltaProps {
  value: string;
  /** `up` uses the brand colour, `down` the danger colour. */
  direction: 'up' | 'down' | 'flat';
  className?: string;
}

/** Change indicator next to a metric, e.g. "+8.8%". */
export function Delta({ value, direction, className }: DeltaProps) {
  return (
    <span
      className={cn(
        'text-small tabular-nums',
        direction === 'up' && 'text-brand',
        direction === 'down' && 'text-danger-solid',
        direction === 'flat' && 'text-muted',
        className,
      )}
    >
      <span className="sr-only">
        {direction === 'up' ? 'Up ' : direction === 'down' ? 'Down ' : ''}
      </span>
      {value}
    </span>
  );
}

const valueSize = {
  sm: 'text-metric-sm',
  md: 'text-metric',
  lg: 'text-metric-lg',
} as const;

export interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  info?: string;
  delta?: DeltaProps;
  /** Muted line under the value, e.g. "visits a month". */
  sub?: ReactNode;
  /** Extra content at the bottom, e.g. a `SplitBar`. */
  children?: ReactNode;
  /** sm = 24px value (detail pages), md = 30px (overview), lg = 34px (summaries). */
  size?: keyof typeof valueSize;
  /** Render without the raised tile, for use inside other surfaces. */
  bare?: boolean;
  className?: string;
}

/** Labelled metric (`k.label` / `k.value` tiles). */
export function StatTile({
  label,
  value,
  info,
  delta,
  sub,
  children,
  size = 'md',
  bare,
  className,
}: StatTileProps) {
  const content = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn('truncate text-ink-3', size === 'md' ? 'text-body' : 'text-small')}
        >
          {label}
        </span>
        {info && <InfoTip content={info} align="end" />}
      </span>
      <span
        className={cn(
          'flex',
          sub ? 'flex-col gap-1' : 'items-baseline justify-between gap-2.5',
        )}
      >
        <span
          className={cn(
            'whitespace-nowrap font-medium tabular-nums tracking-metric',
            valueSize[size],
          )}
        >
          {value}
        </span>
        {delta && <Delta {...delta} />}
        {sub && <span className="truncate text-caption text-muted">{sub}</span>}
      </span>
      {children}
    </>
  );
  const layout = cn(
    'flex flex-col',
    size === 'sm' ? 'gap-3 px-[18px] py-4' : size === 'lg' ? 'gap-4 px-5 py-[18px]' : 'gap-[18px] p-5',
    className,
  );
  if (bare) return <div className={layout}>{content}</div>;
  return <Tile className={layout}>{content}</Tile>;
}

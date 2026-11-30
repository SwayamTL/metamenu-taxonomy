import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

const cardVariants = cva('box-border min-w-0 border border-line-soft bg-surface', {
  variants: {
    padding: {
      none: 'overflow-hidden',
      md: 'p-6',
      lg: 'p-7',
    },
  },
  defaultVariants: { padding: 'none' },
});

export interface CardProps
  extends HTMLAttributes<HTMLElement>,
    VariantProps<typeof cardVariants> {
  /** Render as `section` (default) or `div`. */
  as?: 'section' | 'div' | 'article';
}

/** White surface with a soft border (`.card`). Use `padding="none"` around tables. */
export const Card = forwardRef<HTMLElement, CardProps>(function Card(
  { as: Comp = 'section', padding, className, ...props },
  ref,
) {
  return (
    <Comp
      ref={ref as never}
      className={cn(cardVariants({ padding }), 'rounded-2xl shadow-card', className)}
      {...props}
    />
  );
});

export interface CardHeaderProps {
  title: ReactNode;
  /** Muted number after the title, e.g. row count. */
  count?: ReactNode;
  /** Next to the title, e.g. an InfoTip or Pill. */
  addon?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** `lg` = 18px section title, `md` = 16px semibold sub-section title. */
  size?: 'md' | 'lg';
  /** Set false when the card already has padding. */
  inset?: boolean;
  as?: 'h2' | 'h3';
  className?: string;
}

/** Title row of a card: title, optional count, description and actions. */
export function CardHeader({
  title,
  count,
  addon,
  description,
  actions,
  size = 'lg',
  inset = true,
  as: Heading = 'h2',
  className,
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-4',
        inset && 'px-6 py-5',
        description && 'items-end',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2.5">
          <span className="flex items-baseline gap-2.5">
            <Heading
              className={cn(
                'm-0',
                size === 'lg'
                  ? 'text-heading font-medium tracking-heading'
                  : 'text-title font-semibold',
              )}
            >
              {title}
            </Heading>
            {count !== undefined && (
              <span className="text-body tabular-nums text-muted">{count}</span>
            )}
          </span>
          {addon}
        </div>
        {description && <p className="m-0 text-small text-ink-4">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-4">{actions}</div>}
    </div>
  );
}

const wellColumns = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
} as const;

export interface WellProps extends HTMLAttributes<HTMLElement> {
  /** Grid columns at desktop widths; collapses to two columns on small screens. */
  columns?: keyof typeof wellColumns;
}

/** Recessed grey tray that groups tiles (`.well`). */
export function Well({ columns = 4, className, ...props }: WellProps) {
  return (
    <section
      className={cn(
        'box-border grid gap-2 rounded-2xl border border-line-faint bg-well p-2',
        'max-lg:grid-cols-2',
        wellColumns[columns],
        className,
      )}
      {...props}
    />
  );
}

/** Raised white tile used inside wells and grids (`.tile`). */
export function Tile({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'box-border min-w-0 rounded-xl border border-line-soft bg-surface shadow-tile',
        className,
      )}
      {...props}
    />
  );
}

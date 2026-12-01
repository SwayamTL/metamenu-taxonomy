import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface EmptyStateProps {
  title: ReactNode;
  /** Why it's empty and when that changes. */
  children?: ReactNode;
  /**
   * `card`: a whole section with no data ("No data for Refrigerators yet").
   * `inline`: a dashed box in place of one chart or table ("History not available").
   */
  variant?: 'card' | 'inline';
  /** Names the section for screen readers (card only). */
  'aria-label'?: string;
  className?: string;
}

/** Says plainly that there's nothing to show, instead of an empty chart or made-up numbers. */
export function EmptyState({
  title,
  children,
  variant = 'card',
  className,
  ...props
}: EmptyStateProps) {
  if (variant === 'inline') {
    return (
      <div
        className={cn(
          'box-border flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong p-6 text-center',
          className,
        )}
      >
        <span className="text-body font-medium text-ink">{title}</span>
        {children && <span className="max-w-[380px] text-small text-muted">{children}</span>}
      </div>
    );
  }
  return (
    <section
      aria-label={props['aria-label']}
      className={cn(
        'box-border flex min-w-0 flex-col items-center gap-2.5 rounded-2xl border border-line-soft bg-surface px-8 py-14 text-center shadow-card',
        className,
      )}
    >
      <h2 className="m-0 text-heading font-medium text-ink">{title}</h2>
      {children && (
        <p className="m-0 max-w-[480px] text-body leading-relaxed text-muted">{children}</p>
      )}
    </section>
  );
}

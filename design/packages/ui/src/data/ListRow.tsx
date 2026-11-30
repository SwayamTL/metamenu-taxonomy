import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../lib/cn';

export interface ListRowProps {
  /** Fixed-width leading slot, e.g. a `CheckIcon`. */
  leading?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned value or action. */
  trailing?: ReactNode;
  /** Makes the row a selectable button (`aria-pressed`). */
  onSelect?: () => void;
  selected?: boolean;
  className?: string;
}

/**
 * Bordered row for lists inside cards: technical checks, link opportunities,
 * selectable schema types.
 */
export function ListRow({
  leading,
  title,
  description,
  trailing,
  onSelect,
  selected,
  className,
}: ListRowProps) {
  const classes = cn(
    'grid items-center gap-x-4 gap-y-1.5 border-t border-line-faint px-6 py-3.5',
    leading ? 'grid-cols-[22px_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto]',
    className,
  );
  const body = (
    <>
      {leading && <span className="row-span-2 inline-flex">{leading}</span>}
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className="min-w-0 text-body text-ink">{title}</span>
        {description && <span className="text-caption text-muted">{description}</span>}
      </span>
      {trailing !== undefined && (
        <span className="justify-self-end text-small tabular-nums text-ink-4">{trailing}</span>
      )}
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          classes,
          'w-full cursor-pointer border-t-0 border-b py-[18px] text-left transition-colors',
          selected
            ? 'bg-brand-wash shadow-[inset_2px_0_0_var(--color-brand)]'
            : 'bg-surface hover:bg-surface-hover',
        )}
      >
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
}

export interface CheckIconProps {
  passed: boolean;
  /** Accessible text; defaults to "Passed" / "Needs attention". */
  label?: string;
}

/** Round pass/fail marker for checklists. */
export function CheckIcon({ passed, label }: CheckIconProps) {
  return (
    <span
      role="img"
      aria-label={label ?? (passed ? 'Passed' : 'Needs attention')}
      className={cn(
        'inline-flex size-5 items-center justify-center rounded-full',
        passed ? 'bg-brand-ring text-brand' : 'bg-warning text-warning-icon',
      )}
    >
      {passed ? (
        <Check size={12} strokeWidth={2.5} aria-hidden />
      ) : (
        <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden>
          <path d="M12 7v6" />
          <path d="M12 17h.01" />
        </svg>
      )}
    </span>
  );
}

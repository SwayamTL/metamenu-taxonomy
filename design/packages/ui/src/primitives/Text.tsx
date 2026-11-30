import type { HTMLAttributes } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../lib/cn';

export interface TruncateProps extends HTMLAttributes<HTMLSpanElement> {
  /** Clamp to N lines instead of a single-line ellipsis. */
  lines?: 1 | 2 | 3;
}

/**
 * Ellipsis for long names (`.trunc`, `.clamp2`). Adds a native `title` with the full
 * text when the child is a plain string.
 */
export function Truncate({ lines = 1, className, title, children, ...props }: TruncateProps) {
  return (
    <span
      title={title ?? (typeof children === 'string' ? children : undefined)}
      className={cn(
        'block min-w-0',
        lines === 1 && 'truncate',
        lines === 2 && 'line-clamp-2',
        lines === 3 && 'line-clamp-3',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

/** Secondary line under a table cell value (`.sub`). */
export function SubText({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn('mt-1 block truncate text-caption text-muted', className)}
      {...props}
    />
  );
}

/** Content for screen readers only (`.sr`). */
export function VisuallyHidden({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('sr-only', className)} {...props} />;
}

export interface SpinnerProps {
  size?: number;
  label?: string;
  className?: string;
}

export function Spinner({ size = 16, label = 'Loading', className }: SpinnerProps) {
  return (
    <span role="status" className={cn('inline-flex text-muted', className)}>
      <LoaderCircle size={size} className="animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

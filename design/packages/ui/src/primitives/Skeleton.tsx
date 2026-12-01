import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  /** `text` is a short bar at text height; `block` fills the size you give it with `className`. */
  shape?: 'text' | 'block';
}

/**
 * Grey placeholder shown where content is loading, at the size of the content it stands in for,
 * so nothing jumps when the data arrives. Pulses only when the viewer allows motion.
 * Hidden from screen readers: mark the loading region `aria-busy` instead.
 */
export function Skeleton({ shape = 'block', className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden
      className={cn(
        'bg-sunken motion-safe:animate-pulse',
        shape === 'text' ? 'h-3.5 w-32 rounded-xs' : 'rounded-xl',
        className,
      )}
      {...props}
    />
  );
}

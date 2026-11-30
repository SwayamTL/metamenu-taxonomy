import type { ReactNode } from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../lib/cn';

const calloutVariants = cva('box-border flex border', {
  variants: {
    tone: {
      /** Amber "changes to watch" strip. */
      warning: 'border-warning-wash-line bg-warning-wash',
      /** Grey "Finding" box. */
      neutral: 'border-line-faint bg-surface-hover',
      /** Blue recommendation box. */
      brand: 'border-info-wash-line bg-info-wash',
    },
    layout: {
      inline: 'flex-wrap items-center justify-between gap-3 rounded-xl px-[18px] py-3.5',
      stacked: 'flex-col gap-2.5 rounded-lg p-4',
    },
  },
});

const titleTone = {
  warning: 'text-warning-fg',
  neutral: 'text-ink-4',
  brand: 'text-brand',
} as const;

export interface CalloutProps {
  tone?: 'warning' | 'neutral' | 'brand';
  icon?: ReactNode;
  /** Small label above the body. Turns the callout into a stacked box. */
  title?: ReactNode;
  /** Right of the title (stacked) or right of the text (inline), e.g. a status pill or link. */
  addon?: ReactNode;
  /** Buttons along the bottom of a stacked callout. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Callout({
  tone = 'neutral',
  icon,
  title,
  addon,
  actions,
  children,
  className,
}: CalloutProps) {
  const stacked = title !== undefined || actions !== undefined;
  if (!stacked) {
    return (
      <div className={cn(calloutVariants({ tone, layout: 'inline' }), className)}>
        <span className="inline-flex items-center gap-3 text-body text-ink-3">
          {icon}
          <span>{children}</span>
        </span>
        {addon}
      </div>
    );
  }
  return (
    <div className={cn(calloutVariants({ tone, layout: 'stacked' }), className)}>
      {(title || addon) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={cn('text-caption font-semibold', titleTone[tone])}>{title}</span>
          {addon}
        </div>
      )}
      <div className="flex flex-col gap-2.5 text-body leading-normal">{children}</div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 pt-1">{actions}</div>}
    </div>
  );
}

import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface PageHeaderProps {
  title: ReactNode;
  /** Above the title: a `Breadcrumb` or a plain context line such as the project name. */
  eyebrow?: ReactNode;
  /** Next to the title, e.g. a status `Pill`. */
  badge?: ReactNode;
  /** Below the title, e.g. the audited URL in mono. */
  subtitle?: ReactNode;
  /** Right-aligned buttons. */
  actions?: ReactNode;
  /** `lg` = 44px for section pages, `md` = 40px for detail pages. */
  size?: 'md' | 'lg';
  className?: string;
}

export function PageHeader({
  title,
  eyebrow,
  badge,
  subtitle,
  actions,
  size = 'lg',
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-5', className)}>
      <div className="flex min-w-0 flex-col gap-2.5">
        {typeof eyebrow === 'string' ? (
          <span className="text-body text-muted">{eyebrow}</span>
        ) : (
          eyebrow
        )}
        <div className="flex flex-wrap items-center gap-3.5">
          <h1
            className={cn(
              'm-0 font-medium tracking-display',
              size === 'lg' ? 'text-display' : 'text-display-sm',
            )}
          >
            {title}
          </h1>
          {badge}
        </div>
        {subtitle}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

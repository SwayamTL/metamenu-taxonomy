import { Children, Fragment, type HTMLAttributes, type ReactNode } from 'react';
import { Slot } from 'radix-ui';
import { ChevronRight } from 'lucide-react';
import { cn } from '../lib/cn';

export interface BreadcrumbProps {
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
}

/** Page-header trail: "Appliances › Refrigerators". Separators are inserted automatically. */
export function Breadcrumb({ children, className, ...props }: BreadcrumbProps) {
  const items = Children.toArray(children);
  return (
    <nav aria-label={props['aria-label'] ?? 'Breadcrumb'} className={className}>
      <ol className="flex flex-wrap items-center gap-2 text-body text-muted">
        {items.map((child, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <li aria-hidden className="inline-flex text-subtle">
                <ChevronRight size={14} strokeWidth={1.75} />
              </li>
            )}
            <li className="inline-flex">{child}</li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

export interface BreadcrumbItemProps extends HTMLAttributes<HTMLSpanElement> {
  /** Render a router link (or `<a>`) with crumb styling. */
  asChild?: boolean;
  /** Marks the current page. */
  current?: boolean;
}

export function BreadcrumbItem({ asChild, current, className, ...props }: BreadcrumbItemProps) {
  const Comp = asChild ? Slot.Root : 'span';
  return (
    <Comp
      aria-current={current ? 'page' : undefined}
      className={cn(asChild && 'hover:text-ink-4 hover:underline', className)}
      {...props}
    />
  );
}

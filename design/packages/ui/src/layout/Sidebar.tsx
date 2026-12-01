import { forwardRef, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { Slot } from 'radix-ui';
import { ChevronsUpDown } from 'lucide-react';
import { cn } from '../lib/cn';
import { Avatar } from '../primitives/Avatar';
import { IconButton } from '../primitives/IconButton';

/** Logo slot at the top of the sidebar. Pass an `<img>` or wordmark as children. */
export function SidebarBrand({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex h-9 items-center px-3', className)}>{children}</div>;
}

export interface ProjectSwitcherProps {
  name: string;
  domain: string;
  initials: string;
  onSwitch?: () => void;
  className?: string;
}

/** Current project card with a switch button. */
export function ProjectSwitcher({
  name,
  domain,
  initials,
  onSwitch,
  className,
}: ProjectSwitcherProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 shadow-xs',
        className,
      )}
    >
      <Avatar initials={initials} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body font-medium">{name}</span>
        <span className="truncate text-caption text-muted">{domain}</span>
      </div>
      <IconButton aria-label="Switch project" onClick={onSwitch}>
        <ChevronsUpDown size={16} strokeWidth={1.75} aria-hidden />
      </IconButton>
    </div>
  );
}

export interface NavSectionProps {
  label: string;
  /** Name for screen readers when `label` isn't unique on the page (two "Analysis" navs). */
  'aria-label'?: string;
  children: ReactNode;
  className?: string;
}

/** Labelled group of nav items, e.g. "Analysis". */
export function NavSection({ label, children, className, ...props }: NavSectionProps) {
  return (
    <nav
      aria-label={props['aria-label'] ?? label}
      className={cn('flex flex-col gap-0.5', className)}
    >
      <span className="px-3 pb-2 text-caption text-muted">{label}</span>
      {children}
    </nav>
  );
}

export interface NavItemProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  icon?: ReactNode;
  /** Badge on the right, e.g. number of plan actions. */
  count?: ReactNode;
  /** Marks the item as the current page. Router `NavLink`s set `aria-current` themselves. */
  active?: boolean;
  /** Render a router link as the item. Put the label inside the child element. */
  asChild?: boolean;
}

/**
 * Sidebar navigation link. Active styling keys off `aria-current="page"`, so it works
 * with React Router's `NavLink` out of the box.
 */
export const NavItem = forwardRef<HTMLAnchorElement, NavItemProps>(function NavItem(
  { icon, count, active, asChild, className, children, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : 'a';
  return (
    <Comp
      ref={ref}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'box-border flex h-10 items-center gap-3 rounded-md border border-transparent px-3 text-body text-ink-4 transition-colors',
        'hover:bg-sunken hover:text-ink',
        'aria-[current=page]:border-line aria-[current=page]:bg-surface aria-[current=page]:text-ink aria-[current=page]:shadow-xs',
        '[&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {icon}
      <Slot.Slottable>{children}</Slot.Slottable>
      {count !== undefined && (
        <span className="ml-auto inline-flex h-5 min-w-[22px] items-center justify-center rounded-xs bg-line px-1.5 text-caption text-ink-2 tabular-nums">
          {count}
        </span>
      )}
    </Comp>
  );
});

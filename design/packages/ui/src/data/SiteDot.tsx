import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface SiteDotProps {
  /** The site's colour, from `siteColor(i)`. */
  color: string;
  /** sm = 8px (tables, legends), md = 10px (comparison tables). */
  size?: 'sm' | 'md';
  className?: string;
}

/** The small coloured circle that marks a site everywhere it appears (`.sdot`). Decorative. */
export function SiteDot({ color, size = 'sm', className }: SiteDotProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block shrink-0 rounded-full',
        size === 'sm' ? 'size-2' : 'size-2.5',
        className,
      )}
      style={{ backgroundColor: color }}
    />
  );
}

export interface SiteNameProps {
  name: ReactNode;
  color: string;
  /** The client's own site: medium weight. */
  you?: boolean;
  size?: SiteDotProps['size'];
  className?: string;
}

/** A site's dot followed by its name, e.g. in table headers and legends. */
export function SiteName({ name, color, you, size = 'sm', className }: SiteNameProps) {
  return (
    <span
      className={cn(
        'inline-flex min-w-0 items-center whitespace-nowrap',
        size === 'sm' ? 'gap-[7px]' : 'gap-2.5',
        you && 'font-medium text-ink',
        className,
      )}
    >
      <SiteDot color={color} size={size} />
      <span className="truncate">{name}</span>
    </span>
  );
}

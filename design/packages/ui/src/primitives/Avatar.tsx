import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

const avatarVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center font-semibold text-ink-3',
  {
    variants: {
      shape: {
        square: 'rounded-md border border-line-soft bg-canvas',
        circle: 'rounded-full border-2 border-surface',
      },
      size: {
        sm: 'size-[22px] text-[9px]',
        md: 'size-9 text-small',
      },
    },
    defaultVariants: { shape: 'square', size: 'md' },
  },
);

export interface AvatarProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof avatarVariants> {
  initials: string;
}

/** Initials avatar: square project tile or round competitor marker. */
export function Avatar({ initials, shape, size, className, ...props }: AvatarProps) {
  return (
    <span className={cn(avatarVariants({ shape, size }), className)} {...props}>
      {initials}
    </span>
  );
}

const stackShades = ['bg-avatar-1', 'bg-avatar-2', 'bg-avatar-3'];

export interface AvatarStackProps {
  initials: string[];
  className?: string;
}

/** Overlapping round avatars, e.g. the competitor set in a page header. */
export function AvatarStack({ initials, className }: AvatarStackProps) {
  return (
    <span className={cn('isolate inline-flex', className)} aria-hidden>
      {initials.map((value, index) => (
        <Avatar
          key={`${value}-${index}`}
          initials={value}
          shape="circle"
          size="sm"
          // Earlier avatars sit on top so their initials aren't covered by the next one.
          style={{ zIndex: initials.length - index }}
          className={cn('relative', stackShades[index % stackShades.length], index > 0 && '-ml-[7px]')}
        />
      ))}
    </span>
  );
}

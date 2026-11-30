import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

export const iconButtonVariants = cva(
  [
    'inline-flex shrink-0 cursor-pointer items-center justify-center text-muted transition-colors',
    'hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      size: {
        xs: 'size-[22px] rounded-xs',
        sm: 'size-6 rounded-xs',
        md: 'size-7 rounded-sm',
        lg: 'size-8 rounded-sm',
      },
      variant: {
        ghost: 'bg-transparent',
        outline: 'border border-line bg-surface text-ink-4',
      },
    },
    defaultVariants: { size: 'lg', variant: 'ghost' },
  },
);

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'>,
    VariantProps<typeof iconButtonVariants> {
  /** Required: icon-only controls need an accessible name. */
  'aria-label': string;
  asChild?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { className, size, variant, asChild = false, type, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? 'button')}
      className={cn(iconButtonVariants({ size, variant }), className)}
      {...props}
    />
  );
});

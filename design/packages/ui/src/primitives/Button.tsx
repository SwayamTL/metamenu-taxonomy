import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

export const buttonVariants = cva(
  [
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap',
    'transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'border border-brand bg-brand font-medium text-on-brand shadow-button hover:bg-brand-hover hover:border-brand-hover',
        secondary:
          'border border-line bg-surface text-ink-2 shadow-xs hover:bg-surface-hover hover:text-ink',
        ghost: 'border border-transparent bg-transparent text-ink-3 hover:bg-canvas hover:text-ink',
        text: 'text-small text-ink-4 underline decoration-underline underline-offset-3 hover:text-ink hover:decoration-ink',
      },
      size: {
        sm: 'h-8 rounded-sm px-2.5 text-small',
        md: 'h-10 rounded-md px-3.5 text-body',
        lg: 'h-12 rounded-lg px-4 text-lead',
      },
      pressed: {
        true: '',
        false: '',
      },
    },
    compoundVariants: [
      { variant: 'primary', size: 'sm', className: 'px-3' },
      { variant: 'primary', size: 'md', className: 'px-4' },
      { variant: 'text', className: 'h-auto rounded-none px-0' },
      {
        // "Added" / "In plan" toggle state.
        variant: ['primary', 'secondary'],
        pressed: true,
        className:
          'border-success-line bg-success text-success-fg shadow-none hover:border-success-line hover:bg-success hover:text-success-fg',
      },
    ],
    defaultVariants: { variant: 'secondary', size: 'md', pressed: false },
  },
);

type ButtonVariantProps = Omit<VariantProps<typeof buttonVariants>, 'pressed'>;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonVariantProps {
  /** Render the child element (e.g. a router link) with button styling. */
  asChild?: boolean;
  /**
   * Makes the button a toggle: sets `aria-pressed` and uses the green "added" style when true.
   * Leave undefined for ordinary buttons.
   */
  pressed?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, pressed, asChild = false, type, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? 'button')}
      aria-pressed={pressed}
      className={cn(buttonVariants({ variant, size, pressed: pressed ?? false }), className)}
      {...props}
    />
  );
});

import { forwardRef, type HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';

export const pillVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full leading-none font-medium',
  {
    variants: {
      variant: {
        /** Filled status pill (`.pill`). */
        soft: '',
        /** Bordered badge (`.badge`). */
        outline: 'border font-normal',
      },
      tone: {
        neutral: '',
        success: '',
        warning: '',
        danger: '',
        info: '',
        brand: '',
      },
      size: {
        sm: 'h-5 px-2 text-[11px]',
        md: 'h-6 px-2.5 text-caption',
        lg: 'h-7 px-3 text-small',
      },
    },
    compoundVariants: [
      { variant: 'soft', tone: 'neutral', className: 'bg-neutral text-neutral-fg' },
      { variant: 'soft', tone: 'success', className: 'bg-success text-success-fg' },
      { variant: 'soft', tone: 'warning', className: 'bg-warning text-warning-fg' },
      { variant: 'soft', tone: 'danger', className: 'bg-danger text-danger-fg' },
      { variant: 'soft', tone: 'info', className: 'bg-info text-info-fg' },
      { variant: 'soft', tone: 'brand', className: 'bg-brand-soft text-brand' },
      {
        variant: 'outline',
        tone: 'neutral',
        className: 'border-line-soft bg-surface-hover text-ink-3',
      },
      {
        variant: 'outline',
        tone: 'success',
        className: 'border-success-line bg-success-wash text-success-fg',
      },
      {
        variant: 'outline',
        tone: 'warning',
        className: 'border-warning-line bg-warning-wash text-warning-fg',
      },
      { variant: 'outline', tone: 'danger', className: 'border-danger bg-danger text-danger-fg' },
      {
        variant: 'outline',
        tone: 'info',
        className: 'border-info-wash-line bg-info-wash text-info-fg',
      },
      {
        variant: 'outline',
        tone: 'brand',
        className: 'border-brand-soft-line bg-brand-soft text-brand',
      },
    ],
    defaultVariants: { variant: 'soft', tone: 'neutral', size: 'md' },
  },
);

export interface PillProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof pillVariants> {}

/** Short status label. Colour comes from `tone`; map domain states to tones in `patterns/`. */
export const Pill = forwardRef<HTMLSpanElement, PillProps>(function Pill(
  { className, variant, tone, size, ...props },
  ref,
) {
  return (
    <span ref={ref} className={cn(pillVariants({ variant, tone, size }), className)} {...props} />
  );
});

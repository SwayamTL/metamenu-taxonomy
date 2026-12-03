import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Check } from 'lucide-react';
import { cn } from '../lib/cn';

const selectableVariants = cva(
  [
    'box-border flex w-full min-w-0 cursor-pointer flex-col text-left transition-[border-color,box-shadow]',
    'border hover:border-line-strong',
    'aria-pressed:border-brand',
  ],
  {
    variants: {
      tone: {
        default: 'border-line-soft bg-surface',
        success: 'border-success-wash-line bg-success-wash',
        warning: 'border-warning-wash-line bg-warning-wash',
        neutral: 'border-line bg-neutral-wash',
        info: 'border-info-wash-line bg-info-wash',
        danger: 'border-danger-wash-line bg-danger-wash',
      },
      size: {
        /** Filter buckets and options (`.bucket`, `.opt`). */
        md: 'gap-5 rounded-xl p-5 shadow-tile aria-pressed:shadow-tile-active',
        /** Compact pick cards (`.pick`). */
        sm: 'flex-row items-start gap-2.5 rounded-md border-line p-3 hover:border-chart-4 aria-pressed:shadow-[0_0_0_1px_var(--color-brand)]',
      },
    },
    defaultVariants: { tone: 'default', size: 'md' },
  },
);

export interface SelectableCardProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'>,
    VariantProps<typeof selectableVariants> {
  selected: boolean;
  /** Show a check mark at the end when selected (used by the compact size). */
  showCheck?: boolean;
}

/** Pressable card that toggles a filter or picks an option. Exposes `aria-pressed`. */
export const SelectableCard = forwardRef<HTMLButtonElement, SelectableCardProps>(
  function SelectableCard(
    { selected, tone, size, showCheck, className, children, type, ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type ?? 'button'}
        aria-pressed={selected}
        className={cn(selectableVariants({ tone, size }), className)}
        {...props}
      >
        {children}
        {showCheck && (
          <Check
            size={16}
            aria-hidden
            className={cn('shrink-0 text-brand', !selected && 'invisible')}
          />
        )}
      </button>
    );
  },
);

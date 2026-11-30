import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

const fieldVariants = cva(
  'flex min-w-0 items-center gap-2.5 border border-line bg-surface text-muted transition-[border-color,box-shadow]',
  {
    variants: {
      size: {
        sm: 'h-[34px] rounded-sm px-3 focus-within:border-subtle',
        md: 'h-11 rounded-lg px-3.5 shadow-xs focus-within:border-line-strong focus-within:shadow-[0_0_0_3px_var(--color-brand-ring)]',
      },
    },
    defaultVariants: { size: 'md' },
  },
);

export interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'>,
    VariantProps<typeof fieldVariants> {
  label: string;
  /** Keep the label for screen readers only. Use `placeholder` to show a hint. */
  hideLabel?: boolean;
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  /** Classes for the outer field wrapper. */
  fieldClassName?: string;
}

/** Text input (`.input`, `.field`). */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hideLabel, leadingIcon, trailing, size, className, fieldClassName, id, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={cn('text-small text-ink-3', hideLabel && 'sr-only')}>
        {label}
      </label>
      <div className={cn(fieldVariants({ size }), fieldClassName)}>
        {leadingIcon}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-subtle',
            size === 'sm' ? 'text-small' : 'text-body',
          )}
          {...props}
        />
        {trailing}
      </div>
    </div>
  );
});

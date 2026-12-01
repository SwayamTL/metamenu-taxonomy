import { useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../lib/cn';

export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

export interface SelectProps<V extends string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'onChange' | 'size'
> {
  label: string;
  /** Keep the label for screen readers only (the options say what it is). */
  hideLabel?: boolean;
  options: SelectOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  /** sm = 32px (table toolbars), md = 34px (filter rows). */
  size?: 'sm' | 'md';
}

/**
 * Compact dropdown (`.sel`). A styled native `<select>`: the platform's own picker on phones,
 * full keyboard and screen-reader support, nothing to re-implement.
 */
export function Select<V extends string>({
  label,
  hideLabel,
  options,
  value,
  onValueChange,
  size = 'md',
  className,
  id,
  ...props
}: SelectProps<V>) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      <label htmlFor={selectId} className={cn('text-small text-ink-3', hideLabel && 'sr-only')}>
        {label}
      </label>
      <span className="relative inline-flex items-center">
        <select
          id={selectId}
          value={value}
          onChange={(e) => onValueChange(e.target.value as V)}
          className={cn(
            'cursor-pointer appearance-none rounded-sm border border-line bg-surface pr-7 pl-2.5 text-small text-ink transition-colors hover:border-chart-bar',
            size === 'sm' ? 'h-8' : 'h-[34px]',
          )}
          {...props}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          aria-hidden
          className="pointer-events-none absolute right-[9px] text-muted"
        />
      </span>
    </span>
  );
}

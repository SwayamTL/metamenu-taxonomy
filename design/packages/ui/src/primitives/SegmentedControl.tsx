import type { ReactNode } from 'react';
import { ToggleGroup } from 'radix-ui';
import { cn } from '../lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onValueChange: (value: T) => void;
  'aria-label': string;
  className?: string;
}

/** Single-select pill group (`.segs` / `.seg`), used for filters and ranges. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  className,
  ...props
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Radix allows deselecting the active item; a segmented control always has one.
      onValueChange={(next) => next && onValueChange(next as T)}
      aria-label={props['aria-label']}
      className={cn('inline-flex flex-wrap gap-0.5 rounded-md bg-canvas p-[3px]', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'inline-flex h-8 cursor-pointer items-center gap-2 whitespace-nowrap rounded-sm px-3 text-small text-muted transition-colors',
            'hover:text-ink',
            'data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-segment',
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

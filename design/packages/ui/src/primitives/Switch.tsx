import { useId, type ReactNode } from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '../lib/cn';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Visible label, placed before the switch as in the design. */
  label: ReactNode;
  /** Extra content after the label text, e.g. an InfoTip. */
  labelAddon?: ReactNode;
  disabled?: boolean;
  className?: string;
  /** Stretch label and switch to opposite ends of the container. */
  spread?: boolean;
}

/** On/off toggle (`.sw`) with its label. */
export function Switch({
  checked,
  onCheckedChange,
  label,
  labelAddon,
  disabled,
  className,
  spread,
}: SwitchProps) {
  const id = useId();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 text-small text-ink-3',
        spread && 'flex justify-between',
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <label htmlFor={id} className="cursor-pointer">
          {label}
        </label>
        {labelAddon}
      </span>
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          'relative h-5 w-[34px] shrink-0 cursor-pointer rounded-full bg-toggle-off transition-colors',
          'data-[state=checked]:bg-brand disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            'block size-4 translate-x-0.5 rounded-full bg-surface shadow-thumb transition-transform',
            'data-[state=checked]:translate-x-4',
          )}
        />
      </SwitchPrimitive.Root>
    </span>
  );
}

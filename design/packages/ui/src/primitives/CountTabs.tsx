import type { ReactNode } from 'react';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { cn } from '../lib/cn';

export interface CountTab<V extends string> {
  value: V;
  label: ReactNode;
  count: number;
  /** Before the label, e.g. a `RankingStatusDot`. */
  icon?: ReactNode;
}

export interface CountTabsProps<V extends string> {
  /** Names the tab list for screen readers, e.g. "Page groups". */
  label: string;
  tabs: CountTab<V>[];
  value: V;
  onValueChange: (value: V) => void;
  /** The panel for the selected tab (filters, description, table). */
  children: ReactNode;
  className?: string;
  panelClassName?: string;
}

/**
 * Bordered tabs with a count badge (`.ptab`), for splitting one list into groups.
 * Radix Tabs underneath: arrow keys move between tabs, and the panel is labelled by its tab.
 */
export function CountTabs<V extends string>({
  label,
  tabs,
  value,
  onValueChange,
  children,
  className,
  panelClassName,
}: CountTabsProps<V>) {
  return (
    <TabsPrimitive.Root
      value={value}
      onValueChange={(v) => onValueChange(v as V)}
      className={cn('flex flex-col gap-[18px]', className)}
    >
      <TabsPrimitive.List aria-label={label} className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <TabsPrimitive.Trigger
            key={t.value}
            value={t.value}
            className={cn(
              'group box-border inline-flex h-[38px] cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-[13.5px] whitespace-nowrap text-ink-4 shadow-xs transition-[border-color,color,box-shadow]',
              'hover:border-chart-bar hover:text-ink',
              'data-[state=active]:border-brand data-[state=active]:font-medium data-[state=active]:text-ink data-[state=active]:shadow-[0_0_0_1px_var(--color-brand)]',
            )}
          >
            {t.icon}
            {t.label}
            {/* Read as "Content gap, 5" rather than "Content gap5". */}
            <span className="sr-only">, </span>
            <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-xs bg-sunken px-1.5 text-caption font-medium text-ink-2 tabular-nums group-data-[state=active]:bg-brand-ring group-data-[state=active]:text-brand">
              {t.count}
            </span>
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {/* One panel, always the selected tab's: the groups share a layout. */}
      <TabsPrimitive.Content value={value} className={cn('outline-none', panelClassName)}>
        {children}
      </TabsPrimitive.Content>
    </TabsPrimitive.Root>
  );
}

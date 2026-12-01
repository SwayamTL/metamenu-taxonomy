import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
  className?: string;
  mainClassName?: string;
}

/**
 * Page frame: grey canvas, 256px sidebar and the white main panel.
 * Wraps the sidebar above the panel on narrow screens.
 */
export function AppShell({ sidebar, children, className, mainClassName }: AppShellProps) {
  return (
    <div
      className={cn(
        'box-border flex min-h-screen flex-wrap items-start gap-4 bg-canvas p-4',
        className,
      )}
    >
      <aside
        aria-label="App navigation"
        // min-w-0: long tree labels truncate instead of widening the sidebar and wrapping the main panel below it.
        className="box-border flex min-w-0 flex-[0_0_var(--container-sidebar)] flex-col gap-5 px-1 py-2 max-md:flex-auto"
      >
        {sidebar}
      </aside>
      <main
        className={cn(
          'box-border flex min-w-0 flex-[999_1_640px] flex-col gap-7 rounded-3xl border border-line bg-surface px-9 pt-8 pb-10 shadow-panel',
          'max-md:px-5 max-md:pt-6',
          mainClassName,
        )}
      >
        {children}
      </main>
    </div>
  );
}

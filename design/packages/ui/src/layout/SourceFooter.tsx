import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/** Data-source note at the bottom of a page, e.g. "Source: DataForSEO, Nov 2026". */
export function SourceFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <footer
      className={cn('flex flex-wrap justify-end gap-4 text-caption text-muted', className)}
    >
      {children}
    </footer>
  );
}

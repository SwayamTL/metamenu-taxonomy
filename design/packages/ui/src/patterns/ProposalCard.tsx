import type { ReactNode } from 'react';
import { Tile } from '../layout/Card';

export interface ProposalCardProps {
  name: string;
  url: string;
  /** The shopper need the page would serve. */
  need: string;
  /** Formatted search volume. */
  volume: string;
  volumeLabel?: string;
  /** Competitors that already have such a page. */
  competitors: string;
  /** Usually a `PlanToggleButton`. */
  action?: ReactNode;
}

/** Proposed new subcategory page, with demand and who already ranks. */
export function ProposalCard({
  name,
  url,
  need,
  volume,
  volumeLabel = 'Search vol. a month',
  competitors,
  action,
}: ProposalCardProps) {
  return (
    <Tile className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 gap-y-3.5 px-5 py-[18px]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="m-0 truncate text-lead font-medium" title={name}>
          {name}
        </h3>
        <span className="truncate font-mono text-caption text-ink-4">{url}</span>
        <span className="mt-1 truncate text-small text-ink-4" title={need}>
          {need}
        </span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className="text-heading font-medium tabular-nums tracking-[-0.02em]">{volume}</span>
        <span className="whitespace-nowrap text-caption text-muted">{volumeLabel}</span>
      </div>
      <div className="col-span-full flex items-center justify-between gap-3 border-t border-line-faint pt-3">
        <span className="truncate text-label text-ink-4">
          Have a page: <span className="text-ink">{competitors}</span>
        </span>
        {action}
      </div>
    </Tile>
  );
}

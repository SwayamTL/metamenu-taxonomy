import type { ReactNode } from 'react';
import { SelectableCard, type SelectableCardProps } from '../data/SelectableCard';
import { InfoTip } from '../primitives/Tooltip';
import {
  PriorityPill,
  RankingStatusPill,
  priorityTierMeta,
  rankingStatusMeta,
  type PriorityTier,
  type RankingStatus,
} from './StatusPills';

interface FilterCardBaseProps {
  count: number | string;
  /** Formatted traffic figure, e.g. "168.4K". */
  traffic: string;
  trafficLabel?: string;
  /** Explains how the group is defined. */
  info?: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

export interface FilterCardProps extends FilterCardBaseProps {
  /** The group's pill, top left. */
  pill: ReactNode;
  tone: SelectableCardProps['tone'];
}

/** A group of rows that doubles as a filter: its pill, how many rows, and a traffic figure. */
export function FilterCard({
  pill,
  tone,
  count,
  traffic,
  trafficLabel = 'Competitor traffic',
  info,
  selected,
  onSelect,
  className,
}: FilterCardProps) {
  return (
    <div className={`relative ${className ?? ''}`}>
      <SelectableCard tone={tone} selected={selected} onClick={onSelect} className="h-full">
        <span className="pr-6">{pill}</span>
        <span className="flex items-end justify-between gap-3">
          <span className="text-metric-xl font-medium tracking-metric tabular-nums">{count}</span>
          <span className="flex flex-col items-end gap-1">
            <span className="text-body text-ink tabular-nums">{traffic}</span>
            <span className="text-caption whitespace-nowrap text-muted">{trafficLabel}</span>
          </span>
        </span>
      </SelectableCard>
      {/* Outside the button: interactive content can't nest inside a button. */}
      {info && (
        <span className="absolute top-[22px] right-[18px]">
          <InfoTip content={info} align="end" />
        </span>
      )}
    </div>
  );
}

export interface BucketCardProps extends FilterCardBaseProps {
  status: RankingStatus;
}

/** Ranking bucket that doubles as a filter (Category and Subcategory pages). */
export function BucketCard({ status, ...props }: BucketCardProps) {
  return (
    <FilterCard
      pill={<RankingStatusPill status={status} />}
      tone={rankingStatusMeta[status].surface}
      {...props}
    />
  );
}

export interface PriorityBucketCardProps extends FilterCardBaseProps {
  tier: PriorityTier;
  /** Overrides the pill's text, e.g. "Target leads". */
  label?: string;
}

/** Priority group that doubles as a filter (All categories page). */
export function PriorityBucketCard({ tier, label, ...props }: PriorityBucketCardProps) {
  return (
    <FilterCard
      pill={<PriorityPill tier={tier} label={label} />}
      tone={priorityTierMeta[tier].surface}
      {...props}
    />
  );
}

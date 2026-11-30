import { SelectableCard } from '../data/SelectableCard';
import { InfoTip } from '../primitives/Tooltip';
import { RankingStatusPill, rankingStatusMeta, type RankingStatus } from './StatusPills';

export interface BucketCardProps {
  status: RankingStatus;
  count: number | string;
  /** Formatted traffic figure, e.g. "168.4K". */
  traffic: string;
  trafficLabel?: string;
  /** Explains how the bucket is defined. */
  info?: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

/** Ranking bucket that doubles as a filter (Category page). */
export function BucketCard({
  status,
  count,
  traffic,
  trafficLabel = 'Competitor traffic',
  info,
  selected,
  onSelect,
  className,
}: BucketCardProps) {
  return (
    <div className={`relative ${className ?? ''}`}>
      <SelectableCard
        tone={rankingStatusMeta[status].surface}
        selected={selected}
        onClick={onSelect}
        className="h-full"
      >
        <span className="pr-6">
          <RankingStatusPill status={status} />
        </span>
        <span className="flex items-end justify-between gap-3">
          <span className="text-metric-xl font-medium tabular-nums tracking-metric">{count}</span>
          <span className="flex flex-col items-end gap-1">
            <span className="text-body tabular-nums text-ink">{traffic}</span>
            <span className="whitespace-nowrap text-caption text-muted">{trafficLabel}</span>
          </span>
        </span>
      </SelectableCard>
      {/* Outside the button: interactive content can't nest inside a button. */}
      {info && (
        <span className="absolute right-[18px] top-[22px]">
          <InfoTip content={info} align="end" />
        </span>
      )}
    </div>
  );
}

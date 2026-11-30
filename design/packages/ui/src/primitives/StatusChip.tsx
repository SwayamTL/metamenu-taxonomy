import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type WorkStatus = 'todo' | 'in-progress' | 'done';

export const workStatusLabels: Record<WorkStatus, string> = {
  todo: 'To do',
  'in-progress': 'In progress',
  done: 'Done',
};

const nextStatus: Record<WorkStatus, WorkStatus> = {
  todo: 'in-progress',
  'in-progress': 'done',
  done: 'todo',
};

const toneClass: Record<WorkStatus, string> = {
  todo: 'bg-neutral text-neutral-fg',
  'in-progress': 'bg-info text-info-fg',
  done: 'bg-success text-success-fg',
};

export interface StatusChipProps {
  status: WorkStatus;
  /** When given, the chip becomes a button that cycles To do → In progress → Done. */
  onStatusChange?: (next: WorkStatus) => void;
  /** Optional trailing content, e.g. a count. */
  children?: ReactNode;
  className?: string;
}

export function StatusChip({ status, onStatusChange, children, className }: StatusChipProps) {
  const classes = cn(
    'inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-caption font-medium',
    toneClass[status],
    className,
  );
  const label = workStatusLabels[status];

  if (!onStatusChange) {
    return (
      <span className={classes}>
        {label}
        {children}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={cn(classes, 'cursor-pointer transition-shadow hover:shadow-[0_0_0_1px_rgb(16_24_40/0.18)]')}
      aria-label={`Status: ${label}. Select to change.`}
      onClick={() => onStatusChange(nextStatus[status])}
    >
      {label}
      {children}
    </button>
  );
}

import { Skeleton, cn } from '@metamenu/ui';

const columns = { 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' } as const;

/**
 * Placeholder for a screen whose data is still loading: header, a row of tiles and a card,
 * roughly where the real ones will be, so the page doesn't jump when they arrive.
 */
export function PageSkeleton({
  label,
  tiles = 4,
  withHeader = true,
}: {
  /** Read out to screen readers, e.g. "Loading the overview". */
  label: string;
  tiles?: keyof typeof columns;
  withHeader?: boolean;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-7">
      {withHeader && (
        <div className="flex flex-col gap-3">
          <Skeleton shape="text" className="w-40" />
          <Skeleton shape="text" className="h-10 w-80 rounded-md" />
        </div>
      )}
      <div className={cn('grid gap-3 max-lg:grid-cols-2', columns[tiles])}>
        {Array.from({ length: tiles }, (_, i) => (
          <Skeleton key={i} className="h-[120px]" />
        ))}
      </div>
      <Skeleton className="h-[360px] rounded-2xl" />
    </div>
  );
}

import { Button, Callout } from '@metamenu/ui';

/**
 * One section failed to load. The rest of the screen keeps working; Retry refetches only this
 * section's query.
 */
export function QueryError({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: Error;
  onRetry?: () => void;
}) {
  return (
    <Callout
      tone="warning"
      title={title}
      actions={
        onRetry && (
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {error.message}
    </Callout>
  );
}

import { Fragment } from 'react';
import { cn } from '../lib/cn';

export interface PathCrumbsProps {
  /** Category levels, top first. The last one is emphasised as the page itself. */
  parts: string[];
  /** Use `onTint` inside tinted callouts so chips stay readable. */
  variant?: 'default' | 'onTint';
  /** Keep on one line and clip, instead of wrapping. */
  nowrap?: boolean;
  className?: string;
}

/** Chip-style category path (`.crumb` / `.sep`), e.g. Home / Appliances / Refrigerators. */
export function PathCrumbs({ parts, variant = 'default', nowrap, className }: PathCrumbsProps) {
  return (
    <ol
      className={cn(
        'flex min-w-0 items-center gap-1.5',
        nowrap ? 'overflow-hidden' : 'flex-wrap',
        className,
      )}
    >
      {parts.map((part, index) => {
        const last = index === parts.length - 1;
        return (
          <Fragment key={`${part}-${index}`}>
            <li
              aria-current={last ? 'location' : undefined}
              className={cn(
                'inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-sm px-2.5 text-small',
                last
                  ? 'border border-line bg-surface font-medium text-ink'
                  : variant === 'onTint'
                    ? 'bg-surface text-ink-3'
                    : 'bg-canvas text-ink-3',
              )}
            >
              {part}
            </li>
            {!last && (
              <li aria-hidden className="text-small text-subtle">
                /
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}

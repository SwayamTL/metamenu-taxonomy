import type { ReactNode } from 'react';
import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { Info } from 'lucide-react';
import { cn } from '../lib/cn';

export interface TooltipProps {
  content: ReactNode;
  /** The trigger. Must be a single focusable element (it is rendered with `asChild`). */
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** Max width in px; long URLs and explanations wrap inside it. */
  maxWidth?: number;
  className?: string;
}

/**
 * Dark tooltip (`.tt` / `.tb` in the design). Built on Radix so it repositions near
 * viewport edges, opens on focus and closes on Escape.
 */
export function Tooltip({
  content,
  children,
  side = 'top',
  align = 'center',
  maxWidth = 240,
  className,
}: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={150} skipDelayDuration={300}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            align={align}
            sideOffset={8}
            collisionPadding={12}
            style={{ maxWidth }}
            className={cn(
              'z-50 w-max rounded-sm bg-ink px-2.5 py-2 text-left text-caption font-normal text-on-ink shadow-tooltip',
              'break-words',
              className,
            )}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}

export interface InfoTipProps extends Omit<TooltipProps, 'children' | 'content'> {
  /** Explanation text. Also used as the icon's accessible name. */
  content: string;
  size?: number;
}

/** Small "i" icon that explains a metric on hover or focus. */
export function InfoTip({ content, size = 14, ...tooltipProps }: InfoTipProps) {
  return (
    <Tooltip content={content} {...tooltipProps}>
      <button
        type="button"
        aria-label={content}
        className="inline-flex shrink-0 cursor-help rounded-full text-subtle hover:text-ink focus-visible:text-ink"
      >
        <Info size={size} strokeWidth={1.75} aria-hidden />
      </button>
    </Tooltip>
  );
}

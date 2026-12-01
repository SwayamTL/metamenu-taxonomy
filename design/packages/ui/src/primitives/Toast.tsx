import type { ReactNode } from 'react';
import { Toast as ToastPrimitive } from 'radix-ui';
import { X } from 'lucide-react';
import { cva } from 'class-variance-authority';
import { cn } from '../lib/cn';
import { Button } from './Button';

/**
 * Short, non-blocking messages ("Couldn't add it to the plan"). Render one `ToastProvider` with a
 * `ToastViewport` near the root and a `Toast` per message. Built on Radix Toast: announced to
 * screen readers, F8 jumps to them, swipe or Escape dismisses, and they pause while hovered.
 */
export const ToastProvider = ToastPrimitive.Provider;

export function ToastViewport({ className }: { className?: string }) {
  return (
    <ToastPrimitive.Viewport
      className={cn(
        'fixed right-4 bottom-4 z-50 m-0 flex w-[min(380px,calc(100vw-32px))] list-none flex-col gap-2 p-0 outline-none',
        className,
      )}
    />
  );
}

const toastVariants = cva(
  'box-border flex items-start gap-3 rounded-lg border bg-surface px-4 py-3 shadow-pop',
  {
    variants: {
      tone: {
        neutral: 'border-line',
        success: 'border-success-line',
        error: 'border-danger-solid/30',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

const titleTone = {
  neutral: 'text-ink',
  success: 'text-success-fg',
  error: 'text-danger-fg',
} as const;

export interface ToastProps {
  title: ReactNode;
  description?: ReactNode;
  tone?: 'neutral' | 'success' | 'error';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Milliseconds before it closes on its own. Errors stay longer by default. */
  duration?: number;
  /** One follow-up, e.g. Undo. Closes the toast when clicked. */
  action?: { label: string; onClick: () => void };
  className?: string;
}

export function Toast({
  title,
  description,
  tone = 'neutral',
  open,
  onOpenChange,
  duration,
  action,
  className,
}: ToastProps) {
  return (
    <ToastPrimitive.Root
      open={open}
      onOpenChange={onOpenChange}
      // Errors and toasts you can act on stay longer.
      duration={duration ?? (tone === 'error' || action ? 8000 : 4000)}
      // Errors interrupt the screen reader; the rest wait their turn.
      type={tone === 'error' ? 'foreground' : 'background'}
      className={cn(toastVariants({ tone }), className)}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <ToastPrimitive.Title className={cn('text-body font-medium', titleTone[tone])}>
          {title}
        </ToastPrimitive.Title>
        {description && (
          <ToastPrimitive.Description className="text-small text-ink-3">
            {description}
          </ToastPrimitive.Description>
        )}
      </div>
      {action && (
        <ToastPrimitive.Action altText={action.label} asChild>
          <Button size="sm" variant="text" className="-my-1 shrink-0" onClick={action.onClick}>
            {action.label}
          </Button>
        </ToastPrimitive.Action>
      )}
      <ToastPrimitive.Close
        aria-label="Dismiss"
        className="-mt-0.5 -mr-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-surface-hover hover:text-ink"
      >
        <X size={14} aria-hidden />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
}

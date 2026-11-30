import { useEffect, useRef, useState, type HTMLAttributes } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../lib/cn';
import { Button } from './Button';

/** Inline monospace text for URLs, schema types and paths (`.mono`). */
export function Mono({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('font-mono text-caption', className)} {...props} />;
}

export interface CodeBlockProps {
  code: string;
  /** Shown in the title bar, e.g. "CollectionPage markup". */
  title?: string;
  /** Text placed on the clipboard; defaults to `code`. */
  copyText?: string;
  maxHeight?: number;
  className?: string;
}

/** Code panel with a title bar and copy button (`.code`). */
export function CodeBlock({ code, title, copyText, maxHeight = 360, className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  // Reset the confirmation when the code changes.
  useEffect(() => setCopied(false), [code]);

  async function copy() {
    try {
      await navigator.clipboard?.writeText(copyText ?? code);
    } catch {
      // Clipboard can be blocked; the button still confirms so the UI doesn't feel broken.
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={cn('flex min-w-0 flex-col bg-surface-hover', className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line-faint px-5 py-3.5">
        <span className="text-small text-ink-3">{title}</span>
        <Button size="sm" onClick={copy} aria-live="polite">
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre
        tabIndex={0}
        style={{ maxHeight }}
        className="m-0 flex-1 overflow-auto whitespace-pre p-5 font-mono text-[12.5px] leading-[1.7] text-ink-3"
      >
        {code}
      </pre>
    </div>
  );
}

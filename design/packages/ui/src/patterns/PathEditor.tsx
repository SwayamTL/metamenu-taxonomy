import { Fragment, useId } from 'react';
import { Plus, X } from 'lucide-react';

export interface PathEditorProps {
  /** Levels, top first. The last level is the page itself. */
  value: string[];
  onChange: (levels: string[]) => void;
  newLevelLabel?: string;
}

/** Inline editor for a category path: edit, remove or add levels. */
export function PathEditor({ value, onChange, newLevelLabel = 'New level' }: PathEditorProps) {
  const baseId = useId();

  const update = (index: number, text: string) =>
    onChange(value.map((v, i) => (i === index ? text : v)));
  const remove = (index: number) => {
    if (value.length <= 1) return;
    onChange(value.filter((_, i) => i !== index));
  };
  // New levels go just above the page itself.
  const add = () => {
    const next = [...value];
    next.splice(Math.max(next.length - 1, 0), 0, newLevelLabel);
    onChange(next);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((level, index) => {
        const id = `${baseId}-${index}`;
        const last = index === value.length - 1;
        return (
          <Fragment key={index}>
            <span className="box-border inline-flex h-8 items-center gap-0.5 rounded-sm border border-info-wash-line bg-surface pl-2.5 pr-1 focus-within:border-brand focus-within:shadow-[0_0_0_2px_var(--color-brand-ring)]">
              <label htmlFor={id} className="sr-only">
                Level {index + 1}
              </label>
              <input
                id={id}
                type="text"
                value={level}
                onChange={(e) => update(index, e.target.value)}
                className="min-w-10 bg-transparent text-small text-ink outline-none"
                style={{ width: Math.max(48, Math.min(260, level.length * 7.6 + 6)) }}
              />
              <button
                type="button"
                onClick={() => remove(index)}
                disabled={value.length <= 1}
                aria-label={`Remove ${level || `level ${index + 1}`}`}
                className="inline-flex size-[22px] cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-info-wash hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={12} aria-hidden />
              </button>
            </span>
            {!last && (
              <span aria-hidden className="text-small text-subtle">
                /
              </span>
            )}
          </Fragment>
        );
      })}
      <button
        type="button"
        onClick={add}
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm border border-dashed border-info-solid px-2.5 text-label font-medium text-info-fg hover:bg-surface"
      >
        <Plus size={12} aria-hidden />
        Add level
      </button>
    </div>
  );
}

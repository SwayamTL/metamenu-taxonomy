import { useState } from 'react';
import { SelectableCard } from '../data/SelectableCard';
import { Button } from '../primitives/Button';
import { TextField } from '../primitives/TextField';
import { truncateMiddle } from '../lib/format';

export interface MatchCandidate {
  id: string;
  name: string;
  url: string;
  /** e.g. "9,800 visits a month · avg. position 3.1" */
  meta: string;
}

export type MatchChoice = { kind: 'candidate'; id: string } | { kind: 'url'; url: string };

export interface PageMatchPickerProps {
  title: string;
  candidates: MatchCandidate[];
  onUse: (choice: MatchChoice) => void;
  onCancel: () => void;
}

/**
 * Pick the right competitor page: suggested candidates or a pasted URL.
 * Typically rendered in a detail row under the match being changed.
 */
export function PageMatchPicker({ title, candidates, onUse, onCancel }: PageMatchPickerProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const pasted = draft.trim();
  const canUse = !!pasted || selected !== null;

  const use = () => {
    if (pasted) onUse({ kind: 'url', url: pasted });
    else if (selected) onUse({ kind: 'candidate', id: selected });
  };

  return (
    <div
      role="group"
      aria-label={title}
      className="flex flex-col gap-3 rounded-lg border border-info-wash-line bg-surface p-4 shadow-[0_0_0_3px_var(--color-info-wash)]"
    >
      <span className="text-small font-semibold text-ink-2">{title}</span>
      <div className="grid grid-cols-3 gap-2 max-md:grid-cols-1">
        {candidates.map((c) => (
          <SelectableCard
            key={c.id}
            size="sm"
            showCheck
            selected={selected === c.id}
            onClick={() => setSelected(selected === c.id ? null : c.id)}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-[13.5px] font-medium text-ink">{c.name}</span>
              <span className="truncate font-mono text-caption text-muted" title={c.url}>
                {truncateMiddle(c.url, 38)}
              </span>
              <span className="text-caption tabular-nums text-ink-4">{c.meta}</span>
            </span>
          </SelectableCard>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <TextField
          label="Or paste a URL"
          hideLabel
          size="sm"
          type="url"
          placeholder="Or paste a URL"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canUse) use();
          }}
          className="flex-[1_1_280px]"
        />
        <Button variant="primary" size="sm" onClick={use} disabled={!canUse}>
          Use this page
        </Button>
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

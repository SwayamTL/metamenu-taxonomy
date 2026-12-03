import { Pill, type PillProps, type Tone } from '../primitives/Pill';
import { SiteDot } from '../data/SiteDot';

type PillPassthrough = Omit<PillProps, 'tone' | 'children'>;

/* Each domain vocabulary maps to a tone and default label in one place. */

export type RankingStatus = 'performing' | 'potential' | 'not-ranking' | 'gap';

export const rankingStatusMeta: Record<RankingStatus, { tone: Tone; label: string; surface: 'success' | 'warning' | 'neutral' | 'info' }> = {
  performing: { tone: 'success', label: 'Performing well', surface: 'success' },
  potential: { tone: 'warning', label: 'Ranking potential', surface: 'warning' },
  'not-ranking': { tone: 'neutral', label: 'Not ranking', surface: 'neutral' },
  gap: { tone: 'info', label: 'Content gap', surface: 'info' },
};

/** Dot colour per bucket (tab icons, legends). */
export const rankingStatusDotColor: Record<RankingStatus, string> = {
  performing: 'var(--color-status-performing)',
  potential: 'var(--color-status-potential)',
  'not-ranking': 'var(--color-status-not-ranking)',
  gap: 'var(--color-status-gap)',
};

/** Small coloured dot for a ranking bucket, e.g. before a tab label (`.tdot`). Decorative. */
export function RankingStatusDot({ status, className }: { status: RankingStatus; className?: string }) {
  return <SiteDot color={rankingStatusDotColor[status]} className={className} />;
}

/** Subcategory ranking bucket. */
export function RankingStatusPill({ status, ...props }: { status: RankingStatus } & PillPassthrough) {
  const meta = rankingStatusMeta[status];
  return (
    <Pill tone={meta.tone} {...props}>
      {meta.label}
    </Pill>
  );
}

/** How urgent a category is: how far the leading competitor is ahead, or that the client leads. */
export type PriorityTier = 'high' | 'medium' | 'low' | 'leads';

export const priorityTierMeta: Record<
  PriorityTier,
  { tone: Tone; label: string; surface: 'danger' | 'warning' | 'neutral' | 'success'; color: string }
> = {
  high: { tone: 'danger', label: 'High priority', surface: 'danger', color: 'var(--color-danger-solid)' },
  medium: { tone: 'warning', label: 'Medium priority', surface: 'warning', color: 'var(--color-warning-icon)' },
  low: { tone: 'neutral', label: 'Low priority', surface: 'neutral', color: 'var(--color-chart-2)' },
  leads: { tone: 'success', label: 'You lead', surface: 'success', color: 'var(--color-success-solid)' },
};

/** Category priority. `label` overrides the default text, e.g. "Target leads". */
export function PriorityPill({
  tier,
  label,
  ...props
}: { tier: PriorityTier; label?: string } & PillPassthrough) {
  const meta = priorityTierMeta[tier];
  return (
    <Pill tone={meta.tone} {...props}>
      {label ?? meta.label}
    </Pill>
  );
}

export type ElementStatus = 'present' | 'partial' | 'missing';

const elementMeta: Record<ElementStatus, { tone: Tone; label: string }> = {
  present: { tone: 'success', label: 'Present' },
  partial: { tone: 'warning', label: 'Partial' },
  missing: { tone: 'danger', label: 'Missing' },
};

/** Whether a page has a content element or schema type. */
export function ElementStatusPill({ status, ...props }: { status: ElementStatus } & PillPassthrough) {
  const meta = elementMeta[status];
  return (
    <Pill tone={meta.tone} {...props}>
      {meta.label}
    </Pill>
  );
}

export type MatchState = 'yours' | 'auto' | 'review' | 'confirmed' | 'changed' | 'rejected';

/** Competitor page match state. `confidence` is shown for automatic matches. */
export function MatchPill({
  state,
  confidence,
  ...props
}: { state: MatchState; confidence?: number } & PillPassthrough) {
  const map: Record<MatchState, [Tone, string]> = {
    yours: ['neutral', 'Your page'],
    auto: ['success', `${confidence ?? 0}% match`],
    review: ['warning', `${confidence ?? 0}% match`],
    confirmed: ['success', 'Confirmed'],
    changed: ['info', 'Changed by you'],
    rejected: ['neutral', 'Not a match'],
  };
  const [tone, label] = map[state];
  return (
    <Pill tone={tone} {...props}>
      {label}
    </Pill>
  );
}

export type ActionType = 'new-page' | 'structure' | 'page-fix';

export const actionTypeMeta: Record<ActionType, { tone: Tone; label: string }> = {
  'new-page': { tone: 'info', label: 'New page' },
  structure: { tone: 'warning', label: 'Structure' },
  'page-fix': { tone: 'neutral', label: 'Page fix' },
};

/** Kind of action in the action plan. */
export function ActionTypePill({ type, ...props }: { type: ActionType } & PillPassthrough) {
  const meta = actionTypeMeta[type];
  return (
    <Pill tone={meta.tone} {...props}>
      {meta.label}
    </Pill>
  );
}

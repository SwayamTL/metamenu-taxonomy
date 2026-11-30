import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta = { title: 'Foundations/Tokens' };
export default meta;

const groups: Array<{ name: string; tokens: string[] }> = [
  {
    name: 'Brand',
    tokens: ['brand', 'brand-hover', 'brand-soft', 'brand-soft-line', 'brand-wash', 'brand-ring'],
  },
  {
    name: 'Ink',
    tokens: ['ink', 'ink-2', 'ink-3', 'ink-4', 'muted', 'subtle', 'faint'],
  },
  {
    name: 'Lines and surfaces',
    tokens: [
      'line-strong',
      'line',
      'line-soft',
      'line-faint',
      'surface',
      'surface-hover',
      'canvas',
      'well',
      'sunken',
      'track',
    ],
  },
  {
    name: 'Status',
    tokens: [
      'success',
      'success-fg',
      'success-solid',
      'warning',
      'warning-fg',
      'danger',
      'danger-fg',
      'danger-solid',
      'info',
      'info-fg',
      'info-solid',
      'neutral',
      'neutral-fg',
    ],
  },
  {
    name: 'Charts',
    tokens: ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6', 'chart-bar', 'chart-grid'],
  },
];

export const Colors: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-8">
      {groups.map((group) => (
        <section key={group.name} className="flex flex-col gap-3">
          <h2 className="m-0 text-heading font-medium">{group.name}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
            {group.tokens.map((token) => (
              <div key={token} className="flex flex-col gap-2">
                <span
                  className="h-14 rounded-lg border border-line-soft"
                  style={{ background: `var(--color-${token})` }}
                />
                <code className="font-mono text-caption text-ink-3">{token}</code>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
};

const typeScale = [
  ['display', 'Overview', 'text-display font-medium tracking-display'],
  ['display-sm', 'French door refrigerators', 'text-display-sm font-medium tracking-display'],
  ['metric-xl', '23', 'text-metric-xl font-medium tracking-metric tabular-nums'],
  ['metric-lg', '8', 'text-metric-lg font-medium tracking-metric tabular-nums'],
  ['metric', '465.3K', 'text-metric font-medium tracking-metric tabular-nums'],
  ['metric-sm', '4,880', 'text-metric-sm font-medium tracking-metric tabular-nums'],
  ['heading', 'Subcategories', 'text-heading font-medium tracking-heading'],
  ['title', 'Category structure', 'text-title font-semibold'],
  ['lead', 'Proposed subcategory name', 'text-lead font-medium'],
  ['body', 'Body text for tables and descriptions.', 'text-body'],
  ['small', 'Secondary text and controls.', 'text-small'],
  ['label', 'Table header', 'text-label font-semibold'],
  ['caption', 'Captions, sub-lines and sources.', 'text-caption text-muted'],
  ['mono', 'ajmadison.com/refrigerators/french-door', 'font-mono text-caption'],
] as const;

export const Typography: StoryObj = {
  render: () => (
    <div className="flex flex-col divide-y divide-line-faint">
      {typeScale.map(([name, sample, cls]) => (
        <div key={name} className="grid grid-cols-[140px_1fr] items-baseline gap-6 py-4">
          <code className="font-mono text-caption text-muted">{name}</code>
          <span className={cls}>{sample}</span>
        </div>
      ))}
    </div>
  ),
};

export const RadiusAndElevation: StoryObj = {
  name: 'Radius and elevation',
  render: () => (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-4">
        {(['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', 'full'] as const).map((r) => (
          <div key={r} className="flex flex-col items-center gap-2">
            <span
              className="size-20 border border-line-strong bg-well"
              style={{ borderRadius: `var(--radius-${r})` }}
            />
            <code className="font-mono text-caption text-muted">rounded-{r}</code>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-6 bg-canvas p-6">
        {['xs', 'card', 'tile', 'tile-active', 'panel', 'button', 'pop', 'tooltip'].map((s) => (
          <div key={s} className="flex flex-col items-center gap-2">
            <span
              className="size-24 rounded-xl bg-surface"
              style={{ boxShadow: `var(--shadow-${s})` }}
            />
            <code className="font-mono text-caption text-muted">shadow-{s}</code>
          </div>
        ))}
      </div>
      <p className="m-0 text-small text-ink-4">
        Control heights: pill 24 · small 32 · default 40 · input 44 · large 48. Focus ring: 2px ink
        outline, 2px offset, on every interactive element. Motion: 150ms ease, disabled under
        reduced motion.
      </p>
    </div>
  ),
};

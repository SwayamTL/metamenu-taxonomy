/**
 * Chart colours as CSS variable references, so charts follow the token file.
 * Order matters: series are usually "you" first, then competitors.
 */
export const chartPalette = {
  brand: 'var(--color-chart-1)',
  slate: 'var(--color-chart-2)',
  silver: 'var(--color-chart-3)',
  stone: 'var(--color-chart-4)',
  ink: 'var(--color-chart-5)',
  mist: 'var(--color-chart-6)',
  bar: 'var(--color-chart-bar)',
  barMuted: 'var(--color-chart-bar-muted)',
  success: 'var(--color-success-solid)',
  info: 'var(--color-info-solid)',
  track: 'var(--color-toggle-off)',
} as const;

export type ChartColor = (typeof chartPalette)[keyof typeof chartPalette] | (string & {});

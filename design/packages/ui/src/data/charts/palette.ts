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

/**
 * Site colours in project order: the client first, then each competitor. Pick with `siteColor(i)`
 * so the same site has the same colour in every dot, bar, line and table on every screen.
 */
export const siteColors = [
  'var(--color-site-1)',
  'var(--color-site-2)',
  'var(--color-site-3)',
  'var(--color-site-4)',
  'var(--color-site-5)',
] as const;

/** Colour for the site at `index` in the project (0 = the client). Wraps after five sites. */
export function siteColor(index: number): string {
  return siteColors[((index % siteColors.length) + siteColors.length) % siteColors.length]!;
}

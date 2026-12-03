// Every screen, with data and in its empty states, checked with axe-core (WCAG 2.2 A and AA rules).
// jsdom can't lay out or paint, so colour contrast is checked in Storybook's a11y panel instead.
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import axe from 'axe-core';
import { planItem, seedPlanItems } from './test/fakeApi';
import { renderApp } from './test/renderApp';

async function violations(container: HTMLElement) {
  const results = await axe.run(container, {
    runOnly: {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    },
    rules: {
      'color-contrast': { enabled: false },
      // Each screen renders inside the app frame's <main>; a lone test container has no landmarks.
      region: { enabled: false },
    },
  });
  return results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(' ')).join('\n    ')}`,
  );
}

const screens: Array<[string, string, (() => void)?]> = [
  ['/projects/1', 'Overview'],
  ['/projects/1?metric=backlinks', 'Overview'],
  ['/projects/1/competitors', 'Competitors'],
  ['/projects/1/categories', 'Categories'],
  ['/projects/1/categories?priority=high', 'Categories'],
  ['/projects/1/categories/1', 'Kitchen Appliances'],
  ['/projects/1/categories/300', 'Waffle Makers'],
  ['/projects/1/subcategories/70', 'Microwave Ovens'],
  ['/projects/1/subcategories/70?tab=audit&group=gap', 'Microwave Ovens'],
  ['/projects/1/subcategories/300', 'Waffle Makers'],
  [
    '/projects/1/plan',
    'Action plan',
    () => seedPlanItems([planItem({ subcategory_id: 94, owner: 'Metamenu' })]),
  ],
  ['/projects/1/plan', 'Action plan'],
  ['/projects/1/audit/french-door', 'Page audit'],
  ['/projects/1/design-system', 'Design system'],
];

describe('accessibility', () => {
  it.each(screens)('%s (%s) has no axe violations', async (path, title, seed) => {
    seed?.();
    const { container } = renderApp(path);
    await screen.findByRole('heading', { level: 1, name: title });
    // Let each section's data arrive (skeletons are aria-busy).
    await screen.findByRole('main');
    await new Promise((r) => setTimeout(r, 50));
    const found = await violations(container);
    if (found.length) console.log(`AXE ${path}\n${found.join('\n')}`);
    expect(found).toEqual([]);
  });
});

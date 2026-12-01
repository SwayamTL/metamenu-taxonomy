import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axisFor, changeOver, niceRangeTicks, niceTicks } from './lib/chartAxis';
import { renderApp } from './test/renderApp';

/** Project 1's address for a screen: renderAt('/plan') opens /projects/1/plan. */
const renderAt = (path: string) => renderApp(`/projects/1${path === '/' ? '' : path}`);
const h1 = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('routes', () => {
  it.each([
    ['/', 'Overview'],
    ['/competitors', 'Competitors'],
    ['/plan', 'Action plan'],
    ['/audit/french-door', 'Page audit'],
    ['/design-system', 'Design system'],
  ])('%s renders its page', async (path, title) => {
    renderAt(path);
    expect(await h1(title)).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('/categories renders the project root from the API', async () => {
    renderAt('/categories');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Kitchen Appliances' }),
    ).toBeInTheDocument();
  });

  it('/subcategories/:id renders the subcategory from the API', async () => {
    renderAt('/subcategories/70');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Microwave Ovens' }),
    ).toBeInTheDocument();
  });

  it('redirects unknown paths to the overview', async () => {
    const { router } = renderAt('/nope');
    expect(await h1('Overview')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/1');
  });

  it('opens / and links from before projects were in the URL in the first project', async () => {
    const { router } = renderApp('/categories/1?status=gap');
    expect(await h1('Kitchen Appliances')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/1/categories/1');
    expect(router.state.location.search).toBe('?status=gap');
  });

  it('explains a project that does not exist', async () => {
    renderApp('/projects/42');
    expect(await h1('Project not found')).toBeInTheDocument();
  });
});

describe('sidebar', () => {
  it('shows the category tree only inside the category section', async () => {
    const { unmount } = renderAt('/');
    await h1('Overview');
    expect(screen.queryByRole('tree')).toBeNull();
    unmount();
    renderAt('/subcategories/70');
    const tree = await screen.findByRole('tree', { name: 'Category tree' });
    expect(
      await within(tree).findByRole('treeitem', { name: /^Microwave Ovens/, selected: true }),
    ).toBeInTheDocument();
  });

  it("shows Target's names and marks nodes that aren't on Target's site", async () => {
    renderAt('/subcategories/70');
    const tree = await screen.findByRole('tree', { name: 'Category tree' });
    expect(
      await within(tree).findByRole('treeitem', { name: /^Espresso Machines/ }),
    ).toBeInTheDocument();
    expect(within(tree).queryByText('Espresso Makers')).toBeNull();
    const added = within(tree).getByRole('treeitem', { name: /^Breakfast Sandwich Makers/ });
    expect(within(added).getByText(/Not on Target's site/)).toBeInTheDocument();
    const same = within(tree).getByRole('treeitem', { name: /^Microwave Ovens/ });
    expect(within(same).queryByText(/Not on Target's site/)).toBeNull();
  });

  it('hides content gaps and our proposals when content gaps are off', async () => {
    renderAt('/subcategories/70');
    const tree = await screen.findByRole('tree', { name: 'Category tree' });
    await within(tree).findByRole('treeitem', { name: /^Breakfast Sandwich Makers/ });
    expect(within(tree).getByRole('treeitem', { name: /^Refrigerators/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Show content gaps' }));
    expect(within(tree).queryByRole('treeitem', { name: /^Breakfast Sandwich Makers/ })).toBeNull();
    expect(within(tree).queryByRole('treeitem', { name: /^Refrigerators/ })).toBeNull();
    expect(within(tree).getByRole('treeitem', { name: /^Microwave Ovens/ })).toBeInTheDocument();
  });

  it('navigates between pages', async () => {
    renderAt('/');
    await h1('Overview');
    await userEvent.click(screen.getByRole('link', { name: /Action plan/ }));
    expect(await h1('Action plan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Action plan/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('action plan', () => {
  it('filters, cycles status and removes rows', async () => {
    renderAt('/plan');
    const actions = await screen.findByRole('region', { name: 'Actions' });
    const rows = () => within(actions).getAllByRole('row').length - 1;
    expect(rows()).toBe(8);

    await userEvent.click(within(actions).getByRole('radio', { name: 'Page fixes' }));
    expect(rows()).toBe(2);
    await userEvent.click(within(actions).getByRole('radio', { name: 'All' }));

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Refrigeration from the plan' }),
    );
    expect(rows()).toBe(7);

    const chip = within(actions).getAllByRole('button', { name: /^Status: To do/ })[0]!;
    await userEvent.click(chip);
    expect(
      screen.getByRole('img', { name: 'Done: 1, In progress: 3, To do: 3' }),
    ).toBeInTheDocument();
  });
});

describe('category', () => {
  it('lists the child subcategories and filters them by status', async () => {
    renderAt('/categories/1');
    const table = await screen.findByRole('region', { name: 'Subcategories' });
    const rows = () => within(table).getAllByRole('row').length - 1;
    expect(rows()).toBe(5);
    expect(within(table).getByText("Not on Target's site")).toBeInTheDocument();

    await userEvent.click(within(table).getByRole('radio', { name: 'Content gap' }));
    expect(rows()).toBe(1);
    expect(within(table).getByRole('link', { name: 'Refrigerators' })).toHaveAttribute(
      'href',
      '/projects/1/subcategories/94',
    );
  });

  it('names the leader and shows how far behind the client is', async () => {
    renderAt('/categories');
    const card = await screen.findByRole('region', { name: 'Category comparison' });
    // Best Buy 4,000 vs Target 1,000 visits a month.
    expect(within(card).getByText('Traffic gap to the leader, Best Buy')).toBeInTheDocument();
    expect(within(card).getByText('3,000')).toBeInTheDocument();
  });

  it('gives each site a column and marks the row winner', async () => {
    renderAt('/categories/1');
    const table = await screen.findByRole('region', { name: 'Subcategories' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(headers.slice(0, 5)).toEqual([
      'Subcategory',
      'Target',
      'Best Buy',
      'Walmart',
      'Traffic gap',
    ]);
    const microwaves = within(table).getByRole('link', { name: 'Microwave Ovens' }).closest('tr')!;
    const cells = within(microwaves).getAllByRole('cell');
    expect(cells[2]).toHaveTextContent('4,000 (most traffic)');
    expect(cells[1]).not.toHaveTextContent('most traffic');
    expect(cells[4]).toHaveTextContent('3,000');
    expect(cells[4]).toHaveTextContent('behind Best Buy');
  });

  it('sorts by traffic gap from the header and keeps the sort in the URL', async () => {
    const { router } = renderAt('/categories/1');
    const table = await screen.findByRole('region', { name: 'Subcategories' });
    const firstRow = () => within(table).getAllByRole('row')[1]!;
    const gapHeader = within(table).getByRole('columnheader', { name: /Traffic gap/ });

    await userEvent.click(within(gapHeader).getByRole('button', { name: /Traffic gap/ }));
    expect(router.state.location.search).toBe('?sort=gap-desc');
    expect(gapHeader).toHaveAttribute('aria-sort', 'descending');
    expect(firstRow()).toHaveTextContent('Refrigerators'); // 4,000 behind: no Target page

    await userEvent.click(within(gapHeader).getByRole('button', { name: /Traffic gap/ }));
    expect(router.state.location.search).toBe('?sort=gap-asc');
    expect(firstRow()).toHaveTextContent('Waffle Makers'); // nobody has traffic: gap 0
  });

  it('shows an empty state for a category no site has pages for', async () => {
    renderAt('/categories/300');
    expect(await h1('Waffle Makers')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'No data for this category' })).toHaveTextContent(
      'No data for Waffle Makers yet',
    );
    expect(screen.queryByRole('region', { name: 'Subcategories' })).toBeNull();
  });

  it('adds a content gap to the action plan', async () => {
    renderAt('/categories');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Refrigerators: add to the action plan' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Refrigerators: in the action plan' }),
    ).toBeInTheDocument();
  });

  it('explains a category id that does not exist', async () => {
    renderAt('/categories/999');
    expect(await h1('Category not found')).toBeInTheDocument();
  });
});

describe('subcategory', () => {
  it('re-matches a competitor page and updates the KPIs', async () => {
    renderAt('/subcategories/70');
    // Walmart's match is 80% confident, below the auto-accept threshold.
    expect(await screen.findByText('1 match to review')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Not a match' }));
    expect(screen.getByText('All matches checked')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await userEvent.click(screen.getByRole('button', { name: /Countertop Microwaves/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Use this page' }));
    expect(screen.getByText('Changed by you')).toBeInTheDocument();
    const kpis = screen.getByRole('region', { name: 'Subcategory metrics' });
    expect(within(kpis).getByText('1,762')).toBeInTheDocument();
  });

  it('shows real positions and hides branded keywords by default', async () => {
    renderAt('/subcategories/70');
    await userEvent.click(await screen.findByRole('tab', { name: 'Keywords' }));
    const card = screen.getByRole('region', { name: 'Keywords' });
    expect(within(card).getByText('microwave oven')).toBeInTheDocument();
    expect(within(card).queryByText('ge microwave')).toBeNull();
    await userEvent.click(within(card).getByRole('switch', { name: 'Exclude branded' }));
    expect(within(card).getByText('ge microwave')).toBeInTheDocument();
    expect(within(card).getByText('Only competitors rank')).toBeInTheDocument();
  });

  it('adds a content gap to the action plan and removes it again', async () => {
    renderAt('/subcategories/94');
    await userEvent.click(await screen.findByRole('button', { name: 'Add to action plan' }));
    expect(await screen.findByRole('button', { name: 'In action plan' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'In action plan' }));
    expect(await screen.findByRole('button', { name: 'Add to action plan' })).toBeInTheDocument();
  });

  it('explains a subcategory id that does not exist', async () => {
    renderAt('/subcategories/999');
    expect(await h1('Subcategory not found')).toBeInTheDocument();
  });
});

describe('overview', () => {
  it('shows site_stats KPIs, missing tiles and callouts from the API', async () => {
    renderAt('/');
    const metrics = await screen.findByRole('region', { name: 'Site metrics' });
    expect(within(metrics).getByText('55.7M')).toBeInTheDocument();
    expect(within(metrics).getByText('8,445')).toBeInTheDocument();
    expect(within(metrics).getByText('Not loaded yet')).toBeInTheDocument();
    expect(
      screen.getByText('Organic keywords fell from 14.7M to 8M since November 2025.'),
    ).toBeInTheDocument();
  });
});

describe('overview chart', () => {
  it('charts total traffic by default, with the organic/paid toggles', async () => {
    renderAt('/');
    const metrics = await screen.findByRole('region', { name: 'Site metrics' });
    expect(within(metrics).getByRole('button', { name: /^Total traffic/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const chart = screen.getByRole('region', { name: 'Trend' });
    expect(within(chart).getByRole('heading', { name: 'Total traffic' })).toBeInTheDocument();
    expect(within(chart).getByRole('group', { name: 'Series' })).toBeInTheDocument();
  });

  it('a tile picks the chart, writes it to the URL and drops the organic/paid toggles', async () => {
    const { router } = renderAt('/');
    const metrics = await screen.findByRole('region', { name: 'Site metrics' });
    await userEvent.click(within(metrics).getByRole('button', { name: /^Organic keywords/ }));

    expect(router.state.location.search).toBe('?metric=organic_keywords');
    const chart = screen.getByRole('region', { name: 'Trend' });
    expect(within(chart).getByRole('heading', { name: 'Organic keywords' })).toBeInTheDocument();
    expect(within(chart).getByText('−45.6% since Dec 2024')).toBeInTheDocument();
    expect(within(chart).queryByRole('group', { name: 'Series' })).toBeNull();
    expect(within(metrics).getByRole('button', { name: /^Organic keywords/ })).toHaveTextContent(
      'Showing in chart',
    );
  });

  it('says so instead of drawing when a metric has no history', async () => {
    renderAt('/?metric=authority_score');
    const chart = await screen.findByRole('region', { name: 'Trend' });
    expect(within(chart).getByText('History not available')).toBeInTheDocument();
    expect(within(chart).queryByRole('img')).toBeNull();
  });

  it('falls back to total traffic for a metric it does not know', async () => {
    renderAt('/?metric=nonsense');
    const chart = await screen.findByRole('region', { name: 'Trend' });
    expect(within(chart).getByRole('heading', { name: 'Total traffic' })).toBeInTheDocument();
  });
});

describe('niceTicks', () => {
  it('gives three round steps above zero', () => {
    expect(niceTicks(83_000_000)).toEqual([90_000_000, 60_000_000, 30_000_000, 0]);
    expect(niceTicks(450)).toEqual([450, 300, 150, 0]);
  });
});

describe('niceRangeTicks and axisFor', () => {
  it('covers a narrow band far from zero with round ticks', () => {
    const ticks = niceRangeTicks(28_600_000, 31_500_000);
    expect(ticks[3]).toBeLessThanOrEqual(28_600_000);
    expect(ticks[0]).toBeGreaterThanOrEqual(31_500_000);
    const steps = ticks.slice(0, 3).map((t, i) => t - ticks[i + 1]!);
    expect(new Set(steps).size).toBe(1); // equal steps
    expect(ticks[3]! % steps[0]!).toBe(0); // starts on a round number
  });

  it('starts at zero when the values come near it, and lifts off when they do not', () => {
    expect(axisFor([10, 400]).at(-1)).toBe(0);
    expect(axisFor([8_000_000, 14_700_000]).at(-1)).toBeGreaterThan(0);
  });

  it('handles a flat series', () => {
    const ticks = niceRangeTicks(100, 100);
    expect(ticks[3]).toBeLessThan(100);
    expect(ticks[0]).toBeGreaterThan(100);
  });
});

describe('changeOver', () => {
  it('is the percent change from first to last', () => {
    expect(changeOver([200, 150, 100])).toBe(-50);
    expect(changeOver([0, 10])).toBeNull();
    expect(changeOver([])).toBeNull();
  });
});

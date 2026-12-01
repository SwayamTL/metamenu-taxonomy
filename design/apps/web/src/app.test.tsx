import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { niceTicks } from './pages/OverviewPage';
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
    expect(rows()).toBe(4);
    expect(within(table).getByText("Not on Target's site")).toBeInTheDocument();

    await userEvent.click(within(table).getByRole('radio', { name: 'Content gap' }));
    expect(rows()).toBe(1);
    expect(within(table).getByRole('link', { name: 'Refrigerators' })).toHaveAttribute(
      'href',
      '/projects/1/subcategories/94',
    );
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

describe('niceTicks', () => {
  it('gives three round steps above zero', () => {
    expect(niceTicks(83_000_000)).toEqual([90_000_000, 60_000_000, 30_000_000, 0]);
    expect(niceTicks(450)).toEqual([450, 300, 150, 0]);
  });
});

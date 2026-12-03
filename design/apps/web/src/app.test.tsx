import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axisFor, changeOver, niceRangeTicks, niceTicks } from './lib/chartAxis';
import { failing, planItem, requests, seedPlanItems } from './test/fakeApi';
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

  it('/categories renders All categories', async () => {
    renderAt('/categories');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Categories' }),
    ).toBeInTheDocument();
  });

  it('/categories/:id renders that category from the API', async () => {
    renderAt('/categories/1');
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
  const seed = () =>
    seedPlanItems([
      planItem({
        subcategory_id: 94,
        recommendation_id: 17,
        recommendation: 'Create a category page for Refrigerators',
        evidence: 'Content gap',
        owner: 'Metamenu',
      }),
      planItem({
        subcategory_id: 70,
        action_type: 'page_fix',
        recommendation: 'Add intro copy',
        status: 'in_progress',
      }),
      planItem({
        subcategory_id: 45,
        action_type: 'structure',
        recommendation: 'Move up a level',
        status: 'done',
        owner: 'SEO team',
      }),
    ]);
  const actions = () => screen.findByRole('region', { name: 'Actions' });
  const rowOf = async (name: string) =>
    within(await actions())
      .getByRole('link', { name })
      .closest('tr')!;

  it('lists the plan from the API with names and a live opportunity', async () => {
    seed();
    renderAt('/plan');
    const table = await actions();
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    // Best Buy 4,000 vs no Target page; Espresso Makers shows Target's own name.
    expect(await rowOf('Refrigerators')).toHaveTextContent('4,000 gap');
    expect(await rowOf('Espresso Machines')).toHaveTextContent('3,000 gap');
    expect(
      screen.getByRole('img', { name: 'Done: 1, In progress: 1, To do: 1' }),
    ).toBeInTheDocument();
  });

  it('filters by action type and keeps the filter in the URL', async () => {
    seed();
    const { router } = renderAt('/plan');
    const table = await actions();
    await userEvent.click(within(table).getByRole('radio', { name: 'Page fixes' }));
    expect(router.state.location.search).toBe('?type=page-fix');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
  });

  it('saves a status change, showing it at once', async () => {
    seed();
    renderAt('/plan');
    const row = await rowOf('Refrigerators');
    await userEvent.click(within(row).getByRole('button', { name: /^Status: To do/ }));
    expect(within(row).getByRole('button', { name: /^Status: In progress/ })).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Done: 1, In progress: 2, To do: 0' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(requests).toContain('PATCH /plan-items/1'));
  });

  it('puts the status back and explains when saving fails', async () => {
    seed();
    failing.add('PATCH /plan-items/1');
    renderAt('/plan');
    const row = await rowOf('Refrigerators');
    await userEvent.click(within(row).getByRole('button', { name: /^Status: To do/ }));
    expect(await screen.findByText("Couldn't save the change")).toBeInTheDocument();
    expect(
      within(await rowOf('Refrigerators')).getByRole('button', { name: /^Status: To do/ }),
    ).toBeInTheDocument();
  });

  it('edits the owner in place', async () => {
    seed();
    renderAt('/plan');
    const row = await rowOf('Microwave Ovens');
    await userEvent.click(
      within(row).getByRole('button', { name: 'Add an owner for Microwave Ovens' }),
    );
    await userEvent.type(
      within(row).getByRole('textbox', { name: 'Owner of Microwave Ovens' }),
      'Merch{Enter}',
    );
    expect(
      within(row).getByRole('button', { name: /Owner of Microwave Ovens: Merch/ }),
    ).toBeInTheDocument();
    await waitFor(() => expect(requests).toContain('PATCH /plan-items/2'));
  });

  it('removes a row at once and Undo brings it back with its status', async () => {
    seed();
    renderAt('/plan');
    await rowOf('Microwave Ovens');
    const nav = screen.getByRole('complementary', { name: 'App navigation' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Microwave Ovens from the plan' }),
    );
    expect(within(await actions()).queryByRole('link', { name: 'Microwave Ovens' })).toBeNull();
    expect(within(nav).getByRole('link', { name: /^Action plan\s*2$/ })).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    const back = await within(await actions()).findByRole('link', { name: 'Microwave Ovens' });
    await waitFor(() =>
      expect(
        within(back.closest('tr')!).getByRole('button', { name: /^Status: In progress/ }),
      ).toBeInTheDocument(),
    );
    expect(requests).toContain('POST /projects/1/plan-items');
    expect(requests).toContain('PATCH /plan-items/4');
  });

  it('says so when the plan is empty', async () => {
    renderAt('/plan');
    expect(await screen.findByRole('region', { name: 'Empty action plan' })).toHaveTextContent(
      'Nothing in the action plan yet',
    );
  });
});

describe('all categories', () => {
  // Fake tree: four categories trail Best Buy by 3,000 to 4,000 visits (medium priority) and
  // Waffle Makers has no traffic anywhere.
  const table = () => screen.findByRole('region', { name: 'Categories' });
  const names = (t: HTMLElement) =>
    within(t)
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]!.textContent);

  it('adds the categories up in the KPI tiles', async () => {
    renderAt('/categories');
    const kpis = await screen.findByRole('region', { name: 'Category totals' });
    expect(within(kpis).getByText('3,000')).toBeInTheDocument(); // Target's traffic
    expect(within(kpis).getByText(/^13(\.0)?K$/)).toBeInTheDocument(); // total gap
    expect(within(kpis).getByText('0 of 5')).toBeInTheDocument(); // categories Target leads
    expect(within(kpis).getByText('14.9%')).toBeInTheDocument(); // 3,000 of 20,200
  });

  it('sorts by the biggest gap and links each category to its page', async () => {
    renderAt('/categories');
    const t = await table();
    expect(names(t)[0]).toContain('Refrigerators');
    expect(within(t).getByRole('link', { name: 'Refrigerators' })).toHaveAttribute(
      'href',
      '/projects/1/subcategories/94',
    );
    const waffles = within(t).getByText('Waffle Makers').closest('tr')!;
    expect(waffles).toHaveTextContent('No traffic yet');
  });

  it('filters by priority group and keeps it in the URL', async () => {
    const { router } = renderAt('/categories');
    const groups = await screen.findByRole('region', { name: 'Priority groups' });
    const medium = within(groups).getByRole('button', { name: /^Medium priority\s?4/ });
    await userEvent.click(medium);
    expect(router.state.location.search).toBe('?priority=medium');
    expect(medium).toHaveAttribute('aria-pressed', 'true');
    expect(names(await table())).toHaveLength(4);

    await userEvent.click(within(groups).getByRole('button', { name: /^High priority\s?0/ }));
    expect(router.state.location.search).toBe('?priority=high');
    expect(await table()).toHaveTextContent('No categories in this group.');
  });

  it('plots the categories that have traffic, each circle a link to its page', async () => {
    renderAt('/categories');
    const plot = await screen.findByRole('group', {
      name: /^4 categories plotted by Target's share/,
    });
    const dots = within(plot).getAllByRole('link');
    expect(dots).toHaveLength(4);
    const fridge = dots.find((d) => d.getAttribute('aria-label')?.startsWith('Refrigerators:'));
    expect(fridge).toHaveAttribute('href', '/projects/1/subcategories/94');
  });

  it('adds a category no recommendation covers to the plan, and takes it out again', async () => {
    renderAt('/categories');
    const t = await table();
    // Refrigerators has the content-gap recommendation; the next row has none.
    const name = names(t)[1]!.split(/Medium|High|Low|No traffic/)[0]!;
    const add = await within(t).findByRole('button', { name: `${name}: add to the action plan` });
    await userEvent.click(add);
    const inPlan = await within(t).findByRole('button', { name: `${name}: in the action plan` });
    await waitFor(() => expect(requests).toContain('POST /projects/1/plan-items'));
    await userEvent.click(inPlan);
    await within(t).findByRole('button', { name: `${name}: add to the action plan` });
    await waitFor(() =>
      expect(requests.some((r) => /^DELETE \/plan-items\/\d+$/.test(r))).toBe(true),
    );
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
    renderAt('/categories/1');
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

  it('adds a content gap to the action plan from its own page', async () => {
    renderAt('/categories/1');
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

describe('page-level table', () => {
  const card = () =>
    screen.findByRole('region', { name: 'Page-level performance and opportunities' });
  const rowOf = (c: HTMLElement, name: string) =>
    within(c).getByText(name, { selector: 'a, span' }).closest('tr')!;

  const bucket = (c: HTMLElement, name: RegExp) =>
    within(within(c).getByRole('region', { name: 'Page groups' })).getByRole('button', { name });

  it('splits topics into the four groups and opens the first one with rows', async () => {
    renderAt('/subcategories/70');
    const c = await card();
    // Each group: its count, then the traffic gap summed over its rows.
    expect(bucket(c, /^Performing well\s?1\s?0\s?Traffic gap$/)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(bucket(c, /^Ranking potential\s?2\s?2,086\s?Traffic gap$/)).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(bucket(c, /^Not ranking\s?1\s?350\s?Traffic gap$/)).toBeInTheDocument();
    expect(bucket(c, /^Content gap\s?1\s?210\s?Traffic gap$/)).toBeInTheDocument();
    expect(within(c).getByText('Solo Microwaves')).toBeInTheDocument();
    expect(within(c).getByText('Collection · solo microwave')).toBeInTheDocument();
    expect(within(rowOf(c, 'Solo Microwaves')).getAllByRole('cell')[4]).toHaveTextContent(
      'Target leads',
    );
  });

  it('compares each site, marks the leader and keeps the group in the URL', async () => {
    const { router } = renderAt('/subcategories/70');
    const c = await card();
    await userEvent.click(bucket(c, /^Ranking potential/));
    expect(router.state.location.search).toBe('?group=potential');

    const cells = within(rowOf(c, 'Microwave Ovens')).getAllByRole('cell');
    expect(cells[2]).toHaveTextContent('2,682 (most traffic)');
    expect(cells[4]).toHaveTextContent('1,224');
    expect(cells[4]).toHaveTextContent('behind Best Buy');
    expect(within(cells[2]!).getByRole('link')).toHaveAttribute(
      'href',
      'https://www.bestbuy.com/c/page-20',
    );
    expect(within(rowOf(c, 'Countertop Microwaves')).getAllByRole('cell')[4]).toHaveTextContent(
      '862',
    );
  });

  it("says when a page ranks for nothing, has no data, or doesn't exist", async () => {
    renderAt('/subcategories/70?group=not-ranking');
    const c = await card();
    const cells = within(rowOf(c, 'Over-the-Range Microwaves')).getAllByRole('cell');
    expect(cells[1]).toHaveTextContent('Not ranking');
    expect(cells[2]).toHaveTextContent('No data');
    expect(cells[2]).toHaveTextContent('Not collected');
    expect(cells[4]).toHaveTextContent('behind Walmart');

    await userEvent.click(bucket(c, /^Content gap/));
    expect(
      within(c).getByRole('columnheader', { name: /Content opportunity/ }),
    ).toBeInTheDocument();
    const gap = within(rowOf(c, 'Built-in Microwaves')).getAllByRole('cell');
    expect(gap[1]).toHaveTextContent('No page');
    expect(gap[4]).toHaveTextContent('behind Walmart, benchmark');
  });

  it('sorts by any column and keeps the sort in the URL', async () => {
    const { router } = renderAt('/subcategories/70?group=potential');
    const c = await card();
    const titles = () =>
      within(c)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]!.textContent);
    // Default: biggest gap first.
    expect(titles()[0]).toContain('Microwave Ovens');

    await userEvent.click(within(c).getByRole('button', { name: 'Page' }));
    expect(router.state.location.search).toBe('?group=potential&sort=title%3Aasc');
    expect(titles()[0]).toContain('Countertop Microwaves');
    await userEvent.click(within(c).getByRole('button', { name: 'Page' }));
    expect(titles()[0]).toContain('Microwave Ovens');
    expect(within(c).getByRole('columnheader', { name: /Page/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('filters by text and clears every filter at once', async () => {
    const { router } = renderAt('/subcategories/70?group=potential');
    const c = await card();
    await userEvent.type(within(c).getByRole('searchbox', { name: 'Filter pages' }), 'counter');
    // The table follows the search box a moment later (useDeferredValue), so wait for it.
    expect(await within(c).findByText('Showing 1 of 2')).toBeInTheDocument();
    await userEvent.type(within(c).getByRole('searchbox', { name: 'Filter pages' }), 'xyz');
    expect(await within(c).findByText('No pages match these filters.')).toBeInTheDocument();
    // Every key lands, however fast: the box doesn't wait for the URL.
    expect(within(c).getByRole('searchbox', { name: 'Filter pages' })).toHaveValue('counterxyz');
    await waitFor(() => expect(router.state.location.search).toContain('q=counterxyz'));

    await userEvent.click(within(c).getByRole('button', { name: 'Clear filters' }));
    expect(router.state.location.search).toBe('?group=potential');
    expect(await within(c).findByText('Showing 2 of 2')).toBeInTheDocument();
  });

  it('shows an empty state for a subcategory with no pages or keywords', async () => {
    renderAt('/subcategories/300');
    expect(await h1('Waffle Makers')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'No data for this subcategory' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Subcategory metrics' })).toBeNull();
  });
});

describe('competitors', () => {
  it('lists whole-site organic traffic from the API, biggest first', async () => {
    renderAt('/competitors');
    const card = await screen.findByRole('region', { name: 'Organic traffic' });
    const rows = await within(card).findAllByRole('row');
    expect(rows.slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent)).toEqual([
      'Walmart',
      'Target',
      'Best Buy',
    ]);
    const target = within(rows[2]!).getAllByRole('cell');
    expect(target[1]).toHaveTextContent('55,724,648');
    expect(target[2]).toHaveTextContent('–'); // ranking pages: not loaded yet
  });

  it('shows collection pages only, marked as sample data', async () => {
    renderAt('/competitors');
    await screen.findByRole('region', { name: 'Collection page performance' });
    expect(screen.getAllByText('Sample data')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Traffic by page type' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Page type' })).not.toBeInTheDocument();
  });

  it('picks a metric and keeps it in the URL', async () => {
    const { router } = renderAt('/competitors');
    const card = await screen.findByRole('region', { name: 'Collection page performance' });
    expect(
      within(card).getByRole('heading', { name: 'Organic traffic, collection pages' }),
    ).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('radio', { name: 'Ranking pages' }));
    expect(router.state.location.search).toBe('?metric=pages');
    expect(
      within(card).getByRole('heading', { name: 'Ranking pages, collection pages' }),
    ).toBeInTheDocument();
  });

  it('keeps the sample section when the sites fail to load', async () => {
    failing.add('GET /projects/1/competitors');
    renderAt('/competitors');
    expect(await screen.findByText("Couldn't load the sites")).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Collection page performance' })).toBeInTheDocument();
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

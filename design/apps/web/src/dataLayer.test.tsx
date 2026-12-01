// The data layer's promises: each request is made once and shared, a click refreshes only what it
// changed, view state lives in the URL, and failures roll back and say so.
import { describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { countRequests, failing, requests } from './test/fakeApi';
import { renderApp } from './test/renderApp';

const h1 = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('shared cache', () => {
  it('fetches the tree once for the sidebar and Categories, across navigation', async () => {
    const { router } = renderApp('/projects/1/categories');
    await h1('Kitchen Appliances');
    await act(() => router.navigate('/projects/1/subcategories/70'));
    await h1('Microwave Ovens');
    await act(() => router.navigate('/projects/1/categories'));
    await h1('Kitchen Appliances');

    expect(countRequests('GET /projects/1/subcategories')).toBe(1);
    expect(countRequests('GET /projects/1')).toBe(1);
    expect(countRequests('GET /projects/1/recommendations')).toBe(1);
  });

  it('changing a filter fetches nothing', async () => {
    renderApp('/projects/1/categories/1');
    const table = await screen.findByRole('region', { name: 'Subcategories' });
    const before = requests.length;
    await userEvent.click(within(table).getByRole('radio', { name: 'Content gap' }));
    expect(requests.length).toBe(before);
  });

  it('keeps the current subcategory on screen while the next one loads', async () => {
    const { router } = renderApp('/projects/1/subcategories/70');
    await h1('Microwave Ovens');
    act(() => void router.navigate('/projects/1/subcategories/94'));
    // Still the old page, never an empty "Loading" screen.
    expect(screen.getByRole('heading', { level: 1, name: 'Microwave Ovens' })).toBeInTheDocument();
    expect(await h1('Refrigerators')).toBeInTheDocument();
  });
});

describe('prefetch on hover', () => {
  it('starts loading a screen from the sidebar before the click', async () => {
    renderApp('/projects/1');
    await h1('Overview');
    const nav = screen.getByRole('complementary', { name: 'App navigation' });
    await userEvent.hover(within(nav).getByRole('link', { name: 'Competitors' }));
    await waitFor(() => expect(countRequests('GET /projects/1/competitors')).toBe(1));

    await userEvent.click(within(nav).getByRole('link', { name: 'Competitors' }));
    expect(await h1('Competitors')).toBeInTheDocument();
    expect(countRequests('GET /projects/1/competitors')).toBe(1);
  });

  it('loads a subcategory when its tree link is hovered', async () => {
    renderApp('/projects/1/categories');
    const tree = await screen.findByRole('tree', { name: 'Category tree' });
    const link = await within(tree).findByRole('link', { name: 'Refrigerators' });
    await userEvent.hover(link);
    await waitFor(() => expect(countRequests('GET /projects/1/subcategories/94')).toBe(1));
    expect(countRequests('GET /projects/1/subcategories/94/page-rows')).toBe(1);
  });
});

describe('add to plan', () => {
  it('flips at once and refetches only recommendations and plan items', async () => {
    renderApp('/projects/1/categories');
    const add = await screen.findByRole('button', {
      name: 'Refrigerators: add to the action plan',
    });
    requests.length = 0;
    await userEvent.click(add);

    expect(
      screen.getByRole('button', { name: 'Refrigerators: in the action plan' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(countRequests('GET /projects/1/plan-items')).toBe(1));
    expect(new Set(requests)).toEqual(
      new Set([
        'POST /projects/1/plan-items',
        'GET /projects/1/recommendations',
        'GET /projects/1/plan-items',
      ]),
    );
  });

  it('updates the sidebar count', async () => {
    renderApp('/projects/1/categories');
    const add = await screen.findByRole('button', {
      name: 'Refrigerators: add to the action plan',
    });
    const nav = screen.getByRole('complementary', { name: 'App navigation' });
    expect(within(nav).getByRole('link', { name: /^Action plan$/ })).toBeInTheDocument();
    await userEvent.click(add);
    expect(await within(nav).findByRole('link', { name: /^Action plan\s*1$/ })).toBeInTheDocument();
  });

  it('rolls back and explains when the server says no', async () => {
    failing.add('POST /projects/1/plan-items');
    renderApp('/projects/1/categories');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Refrigerators: add to the action plan' }),
    );
    expect(await screen.findByText("Couldn't add it to the action plan")).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Refrigerators: add to the action plan' }),
    ).toBeInTheDocument();
  });
});

describe('view state in the URL', () => {
  it('reads the category filter from the URL and writes it back', async () => {
    const { router } = renderApp('/projects/1/categories/1?status=gap');
    const table = await screen.findByRole('region', { name: 'Subcategories' });
    expect(within(table).getAllByRole('row')).toHaveLength(2); // header + Refrigerators

    await userEvent.click(within(table).getByRole('radio', { name: 'Ranking potential' }));
    expect(router.state.location.search).toBe('?status=potential');
    await userEvent.click(within(table).getByRole('radio', { name: 'All' }));
    expect(router.state.location.search).toBe('');
  });

  it('opens the subcategory tab named in the URL', async () => {
    renderApp('/projects/1/subcategories/70?tab=audit');
    expect(await screen.findByRole('region', { name: 'Content elements' })).toBeInTheDocument();
  });

  it('ignores values it does not know', async () => {
    renderApp('/projects/1/categories/1?status=nonsense');
    const table = await screen.findByRole('region', { name: 'Subcategories' });
    expect(within(table).getAllByRole('row')).toHaveLength(6);
  });
});

describe('sections fail on their own', () => {
  it('shows the subcategory when only its page-level table fails', async () => {
    failing.add('GET /projects/1/subcategories/70/page-rows');
    renderApp('/projects/1/subcategories/70');
    expect(await h1('Microwave Ovens')).toBeInTheDocument();
    expect(await screen.findByText("Couldn't load the page-level table")).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Page match' })).toBeInTheDocument();

    failing.clear();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('tab', { name: /^Performing well/ })).toBeInTheDocument();
  });
});

describe('preferences', () => {
  it('remembers "Show content gaps" between visits', async () => {
    const first = renderApp('/projects/1/categories');
    await userEvent.click(await screen.findByRole('switch', { name: 'Show content gaps' }));
    first.unmount();

    renderApp('/projects/1/categories');
    expect(await screen.findByRole('switch', { name: 'Show content gaps' })).not.toBeChecked();
  });
});

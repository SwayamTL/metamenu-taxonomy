import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { App } from './App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('routes', () => {
  it.each([
    ['/', 'Overview'],
    ['/competitors', 'Competitors'],
    ['/categories/refrigerators', 'Refrigerators'],
    ['/subcategories/french-door', 'French door refrigerators'],
    ['/plan', 'Action plan'],
    ['/audit/french-door', 'Page audit'],
    ['/design-system', 'Design system'],
  ])('%s renders its page', (path, title) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('redirects unknown paths to the overview', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });
});

describe('sidebar', () => {
  it('shows the category tree only inside the category section', () => {
    const { unmount } = renderAt('/');
    expect(screen.queryByRole('tree')).toBeNull();
    unmount();
    renderAt('/subcategories/french-door');
    const tree = screen.getByRole('tree', { name: 'Category tree' });
    expect(within(tree).getByRole('treeitem', { name: /^French door/, selected: true })).toBeInTheDocument();
  });

  it('navigates between pages', async () => {
    renderAt('/');
    await userEvent.click(screen.getByRole('link', { name: /Action plan/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Action plan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Action plan/ })).toHaveAttribute('aria-current', 'page');
  });
});

describe('action plan', () => {
  it('filters, cycles status and removes rows', async () => {
    renderAt('/plan');
    const actions = screen.getByRole('region', { name: 'Actions' });
    const rows = () => within(actions).getAllByRole('row').length - 1;
    expect(rows()).toBe(8);

    await userEvent.click(within(actions).getByRole('radio', { name: 'Page fixes' }));
    expect(rows()).toBe(2);
    await userEvent.click(within(actions).getByRole('radio', { name: 'All' }));

    await userEvent.click(screen.getByRole('button', { name: 'Remove Refrigeration from the plan' }));
    expect(rows()).toBe(7);

    const chip = within(actions).getAllByRole('button', { name: /^Status: To do/ })[0]!;
    await userEvent.click(chip);
    expect(screen.getByRole('img', { name: 'Done: 1, In progress: 3, To do: 3' })).toBeInTheDocument();
  });
});

describe('subcategory', () => {
  it('re-matches a competitor page and updates the KPIs', async () => {
    renderAt('/subcategories/french-door');
    expect(screen.getByText('1 match to review')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Not a match' }));
    expect(screen.getByText('All matches checked')).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: 'Change' })[0]!);
    await userEvent.click(screen.getByRole('button', { name: /4 Door French Door Refrigerators/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Use this page' }));
    expect(screen.getByText('Changed by you')).toBeInTheDocument();
    // Lowe's (15,300) is now the strongest competitor page.
    expect(screen.getByText("Lowe's traffic")).toBeInTheDocument();
  });

  it('accepts the breadcrumb recommendation and can undo it', async () => {
    renderAt('/subcategories/french-door');
    await userEvent.click(screen.getByRole('button', { name: 'Accept recommendation' }));
    expect(screen.getByText('Accepted')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Accept recommendation' })).toBeInTheDocument();
  });
});

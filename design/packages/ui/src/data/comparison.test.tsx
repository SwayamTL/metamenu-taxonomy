import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SiteValueCell, SortableHeaderCell, Table, TableBody, TableHead, TableRow } from './Table';
import { SiteDot, SiteName } from './SiteDot';
import { SelectableStatTile } from './SelectableStatTile';
import { siteColor } from './charts/palette';

describe('siteColor', () => {
  it('gives the client and each competitor their own token, wrapping after five', () => {
    expect(siteColor(0)).toBe('var(--color-site-1)');
    expect(siteColor(2)).toBe('var(--color-site-3)');
    expect(siteColor(5)).toBe('var(--color-site-1)');
  });
});

describe('SiteDot and SiteName', () => {
  it('draws the dot in the site colour and hides it from screen readers', () => {
    const { container } = render(<SiteDot color="var(--color-site-2)" />);
    const dot = container.firstChild as HTMLElement;
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    expect(dot.style.backgroundColor).toBe('var(--color-site-2)');
  });

  it('shows the name next to the dot', () => {
    render(<SiteName name="Walmart" color="var(--color-site-3)" />);
    expect(screen.getByText('Walmart')).toBeInTheDocument();
  });
});

const header = (sort?: 'asc' | 'desc', onSort = () => {}) => (
  <Table>
    <TableHead>
      <TableRow>
        <SortableHeaderCell sort={sort} onSort={onSort} info="Leader minus you">
          Traffic gap
        </SortableHeaderCell>
      </TableRow>
    </TableHead>
  </Table>
);

describe('SortableHeaderCell', () => {
  it('sorts from a button in the header', async () => {
    const onSort = vi.fn();
    render(header(undefined, onSort));
    await userEvent.click(screen.getByRole('button', { name: 'Traffic gap' }));
    expect(onSort).toHaveBeenCalledOnce();
  });

  it('marks only the sorted column with aria-sort', () => {
    const { rerender } = render(header());
    expect(screen.getByRole('columnheader')).not.toHaveAttribute('aria-sort');
    rerender(header('desc'));
    expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'descending');
    rerender(header('asc'));
    expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'ascending');
  });
});

const cell = (props: Partial<Parameters<typeof SiteValueCell>[0]>) => (
  <Table>
    <TableBody>
      <TableRow>
        <SiteValueCell color="var(--color-site-3)" value="21,400" {...props} />
      </TableRow>
    </TableBody>
  </Table>
);

describe('SiteValueCell', () => {
  it('tints the winner in its site colour and says so to screen readers', () => {
    render(cell({ winner: true }));
    const td = screen.getByRole('cell');
    expect(td).toHaveTextContent('21,400 (most traffic)');
    expect(td.style.backgroundColor).toContain('var(--color-site-3)');
  });

  it('leaves other cells untinted', () => {
    render(cell({}));
    expect(screen.getByRole('cell').style.backgroundColor).toBe('');
  });

  it('links to the page in a new tab, named for screen readers', () => {
    render(
      cell({
        link: { href: 'https://www.walmart.com/browse/x', text: '/browse/x', siteName: 'Walmart' },
      }),
    );
    const link = screen.getByRole('link', {
      name: '/browse/x, opens the Walmart page in a new tab',
    });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows a detail line when there is no link', () => {
    render(cell({ value: 'No data', tone: 'muted', sub: 'Not collected' }));
    expect(screen.getByText('Not collected')).toBeInTheDocument();
  });
});

describe('SelectableStatTile', () => {
  it('is a toggle that reports its state and keeps the info tip outside the button', async () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <SelectableStatTile
        label="Organic keywords"
        value="28.6M"
        info="Keywords you rank for"
        hint="View 24-month trend"
        selected={false}
        onSelect={onSelect}
      />,
    );
    const tile = screen.getByRole('button', { name: /Organic keywords/ });
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    expect(tile).toHaveTextContent('View 24-month trend');
    await userEvent.click(tile);
    expect(onSelect).toHaveBeenCalledOnce();

    rerender(
      <SelectableStatTile
        label="Organic keywords"
        value="28.6M"
        info="Keywords you rank for"
        selected
        onSelect={onSelect}
      />,
    );
    expect(tile).toHaveAttribute('aria-pressed', 'true');
    expect(tile).toHaveTextContent('Showing in chart');
    expect(screen.getByRole('button', { name: 'Keywords you rank for' })).not.toBe(tile);
  });
});

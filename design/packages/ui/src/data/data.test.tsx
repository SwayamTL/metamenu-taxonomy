import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CellStack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from './Table';
import { StatTile } from './StatTile';
import { SelectableCard } from './SelectableCard';
import { CheckIcon, ListRow } from './ListRow';
import { LineChart } from './charts/LineChart';
import { ChartLegend } from './charts/ChartLegend';
import { BarTrack, ComparisonBars, ProgressBar, StackedBar } from './charts/Bars';

describe('Table', () => {
  it('renders headers with info and right-aligned numeric cells', () => {
    render(
      <Table minWidth={600}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Site</TableHeaderCell>
            <TableHeaderCell align="right" info="Monthly visits">
              Traffic
            </TableHeaderCell>
            <TableHeaderCell srOnly>Action</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow tone="dim">
            <TableCell>
              <CellStack primary="Abt" secondary="/refrigerators" monoSecondary />
            </TableCell>
            <TableCell align="right" strikeWhenDim>
              4,100
            </TableCell>
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByRole('columnheader', { name: /Traffic/ })).toHaveClass('text-right');
    expect(screen.getByRole('button', { name: 'Monthly visits' })).toBeInTheDocument();
    expect(screen.getByText('Action')).toHaveClass('sr-only');
    expect(screen.getByRole('cell', { name: '4,100' })).toHaveClass('tabular-nums', 'dim-strike');
    expect(screen.getByText('/refrigerators')).toHaveClass('font-mono');
    expect(screen.getByRole('table')).toHaveStyle({ minWidth: '600px' });
  });
});

describe('StatTile', () => {
  it('shows value, delta with direction for screen readers, and sub text', () => {
    render(
      <>
        <StatTile label="Organic keywords" value="172.9K" delta={{ value: '−9.2%', direction: 'down' }} />
        <StatTile label="Your traffic" value="4,880" sub="visits a month" size="sm" />
      </>,
    );
    expect(screen.getByText('−9.2%')).toHaveClass('text-danger-solid');
    expect(screen.getByText('−9.2%')).toHaveTextContent('Down −9.2%');
    expect(screen.getByText('visits a month')).toBeInTheDocument();
  });
});

describe('SelectableCard and ListRow', () => {
  it('exposes pressed state', async () => {
    const onClick = vi.fn();
    render(
      <SelectableCard selected={false} tone="warning" onClick={onClick}>
        Ranking potential
      </SelectableCard>,
    );
    const card = screen.getByRole('button', { name: 'Ranking potential' });
    expect(card).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(card);
    expect(onClick).toHaveBeenCalled();
  });

  it('renders selectable list rows and check icons', async () => {
    const onSelect = vi.fn();
    render(
      <>
        <ListRow title="ItemList" description="Groups products" onSelect={onSelect} selected />
        <ListRow leading={<CheckIcon passed={false} />} title="Title tag" trailing="71 characters" />
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: /ItemList/ }));
    expect(onSelect).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /ItemList/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('img', { name: 'Needs attention' })).toBeInTheDocument();
  });
});

describe('LineChart', () => {
  const props = {
    'aria-label': 'Monthly traffic',
    labels: ['Jan 2026', 'Feb 2026', 'Mar 2026'],
    yMax: 450,
    yTicks: [450, 300, 150, 0],
    formatValue: (v: number) => `${v}K`,
    series: [
      { key: 'organic', label: 'Organic', data: [350, 360, 396], color: 'var(--color-chart-1)', area: true },
      { key: 'paid', label: 'Paid', data: [60, 65, 69], color: 'var(--color-chart-2)' },
    ],
  };

  it('draws one path per series plus the area fill', () => {
    const { container } = render(<LineChart {...props} />);
    const paths = container.querySelectorAll('svg path');
    expect(paths).toHaveLength(3);
    expect(paths[0]?.getAttribute('fill')).toMatch(/^url\(#/);
  });

  it('shows a hover card on mouse enter', () => {
    const { container } = render(<LineChart {...props} />);
    const hits = container.querySelectorAll('[aria-hidden] > div.flex-1');
    fireEvent.mouseEnter(hits[1]!);
    expect(screen.getAllByText('Feb 2026')).not.toHaveLength(0);
    expect(screen.getAllByText('360K').length).toBeGreaterThan(1);
  });

  it('reads values with the keyboard and clears with Escape', async () => {
    render(<LineChart {...props} />);
    await userEvent.tab();
    const group = screen.getByRole('group', { name: /Monthly traffic/ });
    expect(group).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    const live = within(group).getByText(/Jan 2026: Organic 350K, Paid 60K/);
    expect(live).toHaveAttribute('aria-live', 'polite');
    await userEvent.keyboard('{End}');
    expect(within(group).getByText(/Mar 2026: Organic 396K/)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(within(group).queryByText(/Mar 2026:/)).toBeNull();
  });

  it('includes an accessible data table', () => {
    render(<LineChart {...props} />);
    const table = screen.getByRole('table', { name: 'Monthly traffic' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
  });
});

describe('Legends and bars', () => {
  it('toggles legend items', async () => {
    const onToggle = vi.fn();
    render(
      <ChartLegend
        items={[{ key: 'paid', label: 'Paid', color: 'red' }]}
        hiddenKeys={['paid']}
        onToggle={onToggle}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Paid' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(btn);
    expect(onToggle).toHaveBeenCalledWith('paid');
  });

  it('sizes bars relative to max', () => {
    const { container } = render(<BarTrack value={25} max={100} />);
    expect(container.querySelector('span > span')).toHaveStyle({ width: '25%' });
  });

  it('highlights your row in comparison bars', () => {
    render(
      <ComparisonBars
        title="Organic traffic"
        rows={[
          { label: 'AJ Madison', value: 38.4, display: '38.4K', highlight: true },
          { label: 'Home Depot', value: 118, display: '118.0K' },
        ]}
      />,
    );
    expect(screen.getByText('AJ Madison')).toHaveClass('font-medium');
  });

  it('labels stacked segments over the threshold only', () => {
    render(
      <StackedBar
        segments={[
          { key: 'a', label: 'Collection', value: 90, color: 'blue' },
          { key: 'b', label: 'Blog', value: 5, color: 'grey' },
          { key: 'c', label: 'Product', value: 5, color: 'grey' },
        ]}
      />,
    );
    const bar = screen.getByRole('img');
    expect(bar).toHaveAccessibleName('Collection 90.0%, Blog 5.0%, Product 5.0%');
    expect(within(bar).getByText('90%')).toBeInTheDocument();
    expect(within(bar).queryByText('5%')).toBeNull();
  });

  it('skips empty progress segments', () => {
    render(
      <ProgressBar
        segments={[
          { key: 'done', label: 'Done', value: 1, color: 'green' },
          { key: 'prog', label: 'In progress', value: 0, color: 'blue' },
          { key: 'todo', label: 'To do', value: 5, color: 'grey' },
        ]}
      />,
    );
    const bar = screen.getByRole('img', { name: 'Done: 1, In progress: 0, To do: 5' });
    expect(bar.children).toHaveLength(2);
  });
});

import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CellStack,
  SiteValueCell,
  SortableHeaderCell,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  type SortDirection,
} from './Table';
import { SiteDot, SiteName } from './SiteDot';
import { SelectableStatTile } from './SelectableStatTile';
import { SplitBar } from './charts/Bars';
import { chartPalette, siteColor } from './charts/palette';
import { Card } from '../layout/Card';

const meta: Meta = {
  title: 'Data/Site comparison',
  component: SiteValueCell,
  subcomponents: { SiteDot, SiteName, SortableHeaderCell, SelectableStatTile },
};
export default meta;

const sites = ['Target', 'Best Buy', 'Walmart'];

export const SiteColours: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-3">
      {sites.map((s, i) => (
        <SiteName key={s} name={s} color={siteColor(i)} you={i === 0} size="md" />
      ))}
      <div className="flex gap-2">
        <SiteDot color={siteColor(3)} />
        <SiteDot color={siteColor(4)} />
      </div>
    </div>
  ),
};

type Cell = number | 'none' | 'not-ranking' | 'na';
const rows: Array<{ topic: string; cells: Cell[] }> = [
  { topic: 'French door refrigerators', cells: [4880, 15300, 21400] },
  { topic: 'Smart French door refrigerators', cells: ['not-ranking', 'none', 3100] },
  { topic: 'Stainless steel French door', cells: ['not-ranking', 920, 'na'] },
  { topic: 'French door vs side by side', cells: [1410, 'none', 'none'] },
];

export const ComparisonTable: StoryObj = {
  render: function Render() {
    const [sort, setSort] = useState<SortDirection>('desc');
    const winnerOf = (cells: Cell[]) => {
      let w = -1;
      cells.forEach((c, i) => {
        if (typeof c === 'number' && (w < 0 || c > (cells[w] as number))) w = i;
      });
      return w;
    };
    const sorted = [...rows].sort((a, b) =>
      sort === 'asc' ? a.topic.localeCompare(b.topic) : b.topic.localeCompare(a.topic),
    );
    return (
      <Card>
        <Table minWidth={720}>
          <TableHead>
            <TableRow>
              <SortableHeaderCell
                sort={sort}
                onSort={() => setSort(sort === 'asc' ? 'desc' : 'asc')}
              >
                Page
              </SortableHeaderCell>
              {sites.map((s, i) => (
                <SortableHeaderCell
                  key={s}
                  align="right"
                  onSort={() => {}}
                  leading={<SiteDot color={siteColor(i)} />}
                >
                  {s}
                </SortableHeaderCell>
              ))}
              <TableHeaderCell align="right" info="Leader's traffic minus Target's">
                Traffic gap
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((r) => {
              const w = winnerOf(r.cells);
              return (
                <TableRow key={r.topic}>
                  <TableCell>
                    <CellStack primary={r.topic} secondary="Collection · french door" />
                  </TableCell>
                  {r.cells.map((c, i) => (
                    <SiteValueCell
                      key={i}
                      color={siteColor(i)}
                      winner={i === w}
                      value={
                        typeof c === 'number'
                          ? c.toLocaleString('en-US')
                          : c === 'none'
                            ? 'No page'
                            : c === 'not-ranking'
                              ? 'Not ranking'
                              : 'No data'
                      }
                      tone={
                        c === 'none'
                          ? 'empty'
                          : c === 'not-ranking'
                            ? 'danger'
                            : c === 'na'
                              ? 'muted'
                              : undefined
                      }
                      sub={c === 'na' ? 'Not collected' : undefined}
                      link={
                        typeof c === 'number' || c === 'not-ranking'
                          ? {
                              href: 'https://www.example.com/refrigerators/french-door',
                              text: '/refrigerators/french-door',
                              siteName: sites[i]!,
                            }
                          : undefined
                      }
                    />
                  ))}
                  <TableCell align="right">—</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    );
  },
};

export const SelectableTiles: StoryObj = {
  render: function Render() {
    const [metric, setMetric] = useState('total');
    return (
      <div className="grid w-[720px] grid-cols-3 gap-3">
        <SelectableStatTile
          label="Total traffic"
          value="179.2M"
          delta={{ value: '+8.8%', direction: 'up' }}
          info="Monthly organic and paid traffic"
          hint="View 24-month trend"
          selected={metric === 'total'}
          onSelect={() => setMetric('total')}
        >
          <SplitBar
            segments={[
              { key: 'o', label: 'Organic', percent: 88, color: chartPalette.brand },
              { key: 'p', label: 'Paid', percent: 12, color: chartPalette.silver },
            ]}
          />
        </SelectableStatTile>
        <SelectableStatTile
          label="Organic keywords"
          value="28.6M"
          delta={{ value: '−9.2%', direction: 'down' }}
          info="Keywords you rank for in the top 100"
          hint="View 24-month trend"
          selected={metric === 'kw'}
          onSelect={() => setMetric('kw')}
        />
        <SelectableStatTile
          label="Backlinks"
          value="–"
          sub="Not loaded yet"
          info="Links to your site from other sites"
          hint="View 24-month trend"
          selected={metric === 'bl'}
          onSelect={() => setMetric('bl')}
        />
      </div>
    );
  },
};

import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CellStack,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeaderCell,
  TableRow,
} from './Table';
import { StatTile } from './StatTile';
import { SelectableCard } from './SelectableCard';
import { CheckIcon, ListRow } from './ListRow';
import { SplitBar } from './charts/Bars';
import { chartPalette } from './charts/palette';
import { Card, CardHeader, Well } from '../layout/Card';
import { Pill } from '../primitives/Pill';
import { Button } from '../primitives/Button';

const meta: Meta = {
  title: 'Data/Tables and metrics',
  component: Table,
  subcomponents: {
    TableRow,
    TableHeaderCell,
    TableCell,
    CellStack,
    TableFooter,
    StatTile,
    SelectableCard,
    ListRow,
    CheckIcon,
  },
};
export default meta;

export const DataTable: StoryObj = {
  render: () => (
    <Card>
      <CardHeader title="Organic traffic" />
      <Table minWidth={720}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Site</TableHeaderCell>
            <TableHeaderCell align="right">Organic traffic a month</TableHeaderCell>
            <TableHeaderCell align="right">Ranking pages</TableHeaderCell>
            <TableHeaderCell align="right" info="Monthly organic traffic divided by ranking pages">
              Traffic per page
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <TableCell>The Home Depot</TableCell>
            <TableCell align="right">69,689,433</TableCell>
            <TableCell align="right">1,474,306</TableCell>
            <TableCell align="right">47.3</TableCell>
          </TableRow>
          <TableRow tone="selected">
            <TableCell className="font-medium">AJ Madison</TableCell>
            <TableCell align="right">379,106</TableCell>
            <TableCell align="right">22,831</TableCell>
            <TableCell align="right">16.6</TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <TableFooter>
        <span className="tabular-nums text-muted">2 of 4</span>
        <a href="#all" className="font-medium">
          View all
        </a>
      </TableFooter>
    </Card>
  ),
};

export const RowTones: StoryObj = {
  render: () => (
    <Card>
      <Table minWidth={640}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Page</TableHeaderCell>
            <TableHeaderCell>Match</TableHeaderCell>
            <TableHeaderCell align="right">Traffic a month</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {(
            [
              ['you', 'AJ Madison (you)', 'Your page'],
              ['default', 'Home Depot', '98% match'],
              ['review', 'Abt', '71% match'],
              ['dim', "Lowe's", 'Not a match'],
            ] as const
          ).map(([tone, site, match]) => (
            <TableRow key={site} tone={tone}>
              <TableCell>
                <CellStack primary={site} secondary="example.com/refrigerators/french-door" monoSecondary />
              </TableCell>
              <TableCell>
                <Pill tone={tone === 'review' ? 'warning' : tone === 'default' ? 'success' : 'neutral'}>{match}</Pill>
              </TableCell>
              <TableCell align="right" strikeWhenDim>
                4,880
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  ),
};

export const StatTiles: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6">
      <Well columns={4}>
        <StatTile
          label="Total traffic"
          value="465.3K"
          info="Monthly organic and paid traffic"
          delta={{ value: '+8.8%', direction: 'up' }}
        >
          <SplitBar
            segments={[
              { key: 'org', label: 'Organic', percent: 85.1, color: chartPalette.brand },
              { key: 'paid', label: 'Paid', percent: 14.9, color: chartPalette.silver },
            ]}
          />
        </StatTile>
        <StatTile label="Authority score" value="37" info="Strength of your backlink profile" />
        <StatTile label="Organic keywords" value="172.9K" delta={{ value: '−9.2%', direction: 'down' }} />
        <StatTile label="Actions" value="8" size="lg" />
      </Well>
      <div className="grid grid-cols-5 gap-3">
        <StatTile size="sm" label="Your traffic" value="4,880" sub="visits a month" info="Monthly organic visits" />
        <StatTile size="sm" label="Traffic gap" value="−16,520" sub="vs Home Depot" />
      </div>
    </div>
  ),
};

export const SelectableCards: StoryObj = {
  render: function Render() {
    const [picked, setPicked] = useState<string | null>('b');
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-4 gap-2">
          {(['default', 'success', 'warning', 'neutral', 'info'] as const).map((tone) => (
            <SelectableCard key={tone} tone={tone} selected={picked === tone} onClick={() => setPicked(picked === tone ? null : tone)}>
              <span className="text-body font-medium">{tone}</span>
            </SelectableCard>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {['a', 'b', 'c'].map((id) => (
            <SelectableCard key={id} size="sm" showCheck selected={picked === id} onClick={() => setPicked(id)}>
              <span className="flex flex-col gap-1">
                <span className="text-[13.5px] font-medium">Candidate {id.toUpperCase()}</span>
                <span className="font-mono text-caption text-muted">lowes.com/pl/{id}</span>
              </span>
            </SelectableCard>
          ))}
        </div>
      </div>
    );
  },
};

export const ListRows: StoryObj = {
  render: function Render() {
    const [selected, setSelected] = useState('ItemList');
    return (
      <div className="grid grid-cols-2 gap-5">
        <Card>
          <CardHeader size="md" title="Technical SEO" count="3 of 6 passing" />
          <ListRow leading={<CheckIcon passed />} title="Indexable" trailing="Yes" />
          <ListRow
            leading={<CheckIcon passed={false} />}
            title="Title tag"
            description="Shorten to under 60 characters to avoid truncation"
            trailing="71 characters"
          />
          <ListRow
            title={<span className="font-mono text-label">/refrigerators</span>}
            description="Anchor text: French door refrigerators · 38,400 visits"
            trailing={<Button size="sm">Add link</Button>}
          />
        </Card>
        <Card>
          {['CollectionPage', 'ItemList', 'FAQPage'].map((name) => (
            <ListRow
              key={name}
              title={<span className="font-mono font-medium">{name}</span>}
              description="What this schema type does"
              trailing={<Pill tone="danger">Missing</Pill>}
              selected={selected === name}
              onSelect={() => setSelected(name)}
            />
          ))}
        </Card>
      </div>
    );
  },
};

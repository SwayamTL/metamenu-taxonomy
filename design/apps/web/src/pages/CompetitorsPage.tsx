import { useState } from 'react';
import { Download, ListChecks } from 'lucide-react';
import {
  Button,
  Card,
  CardHeader,
  ChartLegend,
  IconButton,
  InfoTip,
  PageHeader,
  SegmentedControl,
  SourceFooter,
  StackedBar,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tooltip,
  chartPalette,
  cn,
  formatCompact,
  formatNumber,
} from '@metamenu/ui';
import {
  pageTypes,
  siteTraffic,
  trafficMix,
  trafficPerPage,
  youName,
  type PageType,
} from '../mocks/competitors';
import { project } from '../mocks/project';

const typeColors: Record<PageType, { color: string; text: string }> = {
  collection: { color: chartPalette.brand, text: 'var(--color-on-brand)' },
  product: { color: chartPalette.ink, text: 'var(--color-on-brand)' },
  blog: { color: chartPalette.stone, text: 'var(--color-ink)' },
  other: { color: chartPalette.mist, text: 'var(--color-ink-3)' },
};

export function CompetitorsPage() {
  const [mode, setMode] = useState<'share' | 'visits'>('share');
  const [excludeOther, setExcludeOther] = useState(true);

  const shownTypes = excludeOther ? pageTypes.filter((t) => t.key !== 'other') : pageTypes;
  const totalOf = (row: (typeof trafficMix)[number]) =>
    shownTypes.reduce((sum, t) => sum + row[t.key], 0);
  const maxTotal = Math.max(...trafficMix.map(totalOf));

  return (
    <>
      <PageHeader
        title="Competitors"
        actions={
          <Button variant="primary">
            <Download size={16} aria-hidden />
            Export
          </Button>
        }
      />

      <Card>
        <CardHeader title="Organic traffic" />
        <Table minWidth={1000}>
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
            {siteTraffic.map((s) => {
              const you = s.name === youName;
              return (
                <TableRow key={s.name} tone={you ? 'selected' : 'default'}>
                  <TableCell className={cn('whitespace-nowrap', you && 'font-medium')}>
                    {s.name}
                  </TableCell>
                  <TableCell align="right">{formatNumber(s.organic)}</TableCell>
                  <TableCell align="right">{formatNumber(s.pages)}</TableCell>
                  <TableCell align="right">{(s.organic / s.pages).toFixed(1)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Card padding="md" className="flex flex-col gap-6">
        <CardHeader
          inset={false}
          title="Traffic by page type"
          actions={
            <>
              <Switch
                label='Exclude "Other"'
                labelAddon={
                  <InfoTip
                    align="end"
                    content="Other covers pages we could not classify as collection, product or blog. Hiding it makes the three main page types easier to compare."
                  />
                }
                checked={excludeOther}
                onCheckedChange={setExcludeOther}
              />
              <SegmentedControl
                aria-label="Show as"
                value={mode}
                onValueChange={setMode}
                options={[
                  { value: 'share', label: 'Share' },
                  { value: 'visits', label: 'Traffic' },
                ]}
              />
              <Tooltip content="Page type rules" align="end">
                <IconButton variant="outline" aria-label="Page type rules">
                  <ListChecks size={16} aria-hidden />
                </IconButton>
              </Tooltip>
            </>
          }
        />
        <ChartLegend
          aria-label="Page types"
          className="gap-5 text-small"
          items={shownTypes.map((t) => ({
            key: t.key,
            label: t.label,
            color: typeColors[t.key].color,
            shape: 'square' as const,
          }))}
        />
        <div className="flex flex-col gap-[18px]">
          {trafficMix.map((row) => {
            const total = totalOf(row);
            return (
              <div
                key={row.name}
                className="grid grid-cols-[minmax(120px,160px)_minmax(0,1fr)_minmax(72px,96px)] items-center gap-5"
              >
                <span className={cn('text-body', row.name === youName && 'font-medium')}>
                  {row.name}
                </span>
                <StackedBar
                  scale={mode === 'share' ? 1 : total / maxTotal}
                  showPercentages={mode === 'share'}
                  formatValue={(v) => `${formatNumber(v)} visits`}
                  segments={shownTypes.map((t) => ({
                    key: t.key,
                    label: t.label,
                    value: row[t.key],
                    color: typeColors[t.key].color,
                    textColor: typeColors[t.key].text,
                  }))}
                />
                <span className="text-right text-body tabular-nums">{formatCompact(total)}</span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardHeader
          size="md"
          title="Traffic per page"
          addon={<InfoTip content="Monthly organic traffic divided by ranking pages of each type" />}
        />
        <Table minWidth={520}>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Site</TableHeaderCell>
              <TableHeaderCell align="right">Product</TableHeaderCell>
              <TableHeaderCell align="right">Collection</TableHeaderCell>
              <TableHeaderCell align="right">Blog</TableHeaderCell>
              <TableHeaderCell align="right">Other</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {trafficPerPage.map((p) => {
              const you = p.name === youName;
              return (
                <TableRow key={p.name} tone={you ? 'selected' : 'default'}>
                  <TableCell className={cn('whitespace-nowrap', you && 'font-medium')}>
                    {p.name}
                  </TableCell>
                  <TableCell align="right">{p.product.toFixed(1)}</TableCell>
                  <TableCell align="right" className="font-medium">
                    {p.collection.toFixed(1)}
                  </TableCell>
                  <TableCell align="right">{p.blog.toFixed(1)}</TableCell>
                  <TableCell align="right">{formatNumber(Math.round(p.other))}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <SourceFooter>Source: {project.source}</SourceFooter>
    </>
  );
}

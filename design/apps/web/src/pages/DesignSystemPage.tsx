import { useState, type ReactNode } from 'react';
import {
  ClipboardCheck,
  Copy,
  Download,
  LayoutDashboard,
  ListTree,
  Search,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import {
  ActionTypePill,
  Avatar,
  AvatarStack,
  BarTrack,
  Breadcrumb,
  BreadcrumbItem,
  BucketCard,
  Button,
  Callout,
  Card,
  CardHeader,
  CellStack,
  ChartLegend,
  CheckIcon,
  CodeBlock,
  CountTabs,
  EmptyState,
  ComparisonBars,
  ElementStatusPill,
  IconButton,
  InfoTip,
  LineChart,
  ListRow,
  MatchPill,
  Mono,
  NavItem,
  NavSection,
  PageHeader,
  PageMatchPicker,
  PathCrumbs,
  PathEditor,
  Pill,
  PlanToggleButton,
  ProgressBar,
  ProjectSwitcher,
  ProposalCard,
  RankingStatusDot,
  RankingStatusPill,
  Select,
  SelectableStatTile,
  SegmentedControl,
  SelectableCard,
  SiteName,
  SiteValueCell,
  SortableHeaderCell,
  SourceFooter,
  Spinner,
  SplitBar,
  StackedBar,
  StatTile,
  StatusChip,
  SubText,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextField,
  Tile,
  Tooltip,
  TreeNav,
  Truncate,
  Well,
  chartPalette,
  rankingStatusMeta,
  siteColor,
  type RankingStatus,
  type WorkStatus,
} from '@metamenu/ui';
import { categoryTree, project } from '../mocks/project';
import { trafficMonths, trafficSeries } from '../mocks/overview';

/* ----------------------------------------------------------------- helpers */

const sections = [
  ['foundations', 'Foundations'],
  ['buttons', 'Buttons'],
  ['status', 'Status and feedback'],
  ['inputs', 'Inputs and selection'],
  ['navigation', 'Navigation'],
  ['surfaces', 'Surfaces'],
  ['data', 'Data display'],
  ['comparison', 'Site comparison'],
  ['charts', 'Charts'],
  ['patterns', 'Domain patterns'],
] as const;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-6 flex-col gap-5">
      <h2 id={`${id}-title`} className="m-0 border-b border-line pb-3 text-heading font-medium tracking-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One labelled example. */
function Specimen({ name, note, children, className }: { name: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-3 ${className ?? ''}`}>
      <div className="flex items-baseline gap-2">
        <Mono className="text-label font-medium text-ink-2">{name}</Mono>
        {note && <span className="text-caption text-muted">{note}</span>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <div className={`grid gap-8 max-lg:grid-cols-1 ${cols === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {children}
    </div>
  );
}

const colorGroups: Array<[string, string[]]> = [
  ['Brand', ['brand', 'brand-hover', 'brand-soft', 'brand-wash', 'brand-ring']],
  ['Ink', ['ink', 'ink-2', 'ink-3', 'ink-4', 'muted', 'subtle', 'faint']],
  ['Lines and surfaces', ['line-strong', 'line', 'line-soft', 'line-faint', 'surface', 'surface-hover', 'canvas', 'well', 'sunken']],
  ['Status', ['success', 'success-fg', 'warning', 'warning-fg', 'danger', 'danger-fg', 'info', 'info-fg', 'neutral', 'neutral-fg']],
  ['Charts', ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6', 'chart-bar']],
];

const typeScale: Array<[string, string, string]> = [
  ['display · 44', 'Overview', 'text-display font-medium tracking-display'],
  ['display-sm · 40', 'French door refrigerators', 'text-display-sm font-medium tracking-display'],
  ['metric · 30', '465.3K', 'text-metric font-medium tracking-metric tabular-nums'],
  ['heading · 18', 'Subcategories', 'text-heading font-medium tracking-heading'],
  ['title · 16', 'Category structure', 'text-title font-semibold'],
  ['body · 14', 'Body text for tables and descriptions.', 'text-body'],
  ['small · 13', 'Secondary text and controls.', 'text-small'],
  ['caption · 12', 'Captions, sub-lines and sources.', 'text-caption text-muted'],
  ['mono · 12', 'target.com/refrigerators/french-door', 'font-mono text-caption'],
];

/* -------------------------------------------------------------------- page */

export function DesignSystemPage() {
  const [range, setRange] = useState<'6m' | '1y' | '2y'>('1y');
  const [hidden, setHidden] = useState<string[]>([]);
  const [tab, setTab] = useState('a');
  const [switchOn, setSwitchOn] = useState(true);
  const [status, setStatus] = useState<WorkStatus>('todo');
  const [added, setAdded] = useState(false);
  const [bucket, setBucket] = useState<RankingStatus | null>('potential');
  const [pick, setPick] = useState<string | null>('b');
  const [schema, setSchema] = useState('ItemList');
  const [kpi, setKpi] = useState('traffic');
  const [group, setGroup] = useState<RankingStatus>('potential');
  const [pageType, setPageType] = useState('all');
  const [gapSort, setGapSort] = useState<'asc' | 'desc'>('desc');
  const [levels, setLevels] = useState(['Home', 'Appliances', 'Refrigerators', 'French door refrigerators']);

  const months = trafficMonths.slice(-12);
  const lineSeries = [
    { key: 'organic', label: 'Organic', color: chartPalette.brand, area: true, data: trafficSeries.organic.slice(-12) },
    { key: 'paid', label: 'Paid', color: chartPalette.slate, data: trafficSeries.paid.slice(-12) },
  ];

  return (
    <>
      <PageHeader
        eyebrow="@metamenu/ui"
        title="Design system"
        subtitle={
          <p className="m-0 max-w-[640px] text-body text-ink-4">
            Every component in the library on one page, using the same tokens as the app. For each
            component's full set of props and states, run Storybook (<Mono>pnpm storybook</Mono>).
          </p>
        }
      />

      <nav aria-label="Sections" className="flex flex-wrap gap-2">
        {sections.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-line px-3 py-1 text-small text-ink-3 hover:bg-surface-hover hover:text-ink">
            {label}
          </a>
        ))}
      </nav>

      {/* ------------------------------------------------------ Foundations */}
      <Section id="foundations" title="Foundations">
        <div className="flex flex-col gap-6">
          {colorGroups.map(([group, tokens]) => (
            <Specimen key={group} name={group}>
              <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-3">
                {tokens.map((t) => (
                  <div key={t} className="flex flex-col gap-1.5">
                    <span className="h-11 rounded-md border border-line-soft" style={{ background: `var(--color-${t})` }} />
                    <Mono className="text-muted">{t}</Mono>
                  </div>
                ))}
              </div>
            </Specimen>
          ))}
        </div>
        <Grid>
          <Specimen name="Type scale" note="Inter, JetBrains Mono">
            <div className="flex w-full flex-col divide-y divide-line-faint">
              {typeScale.map(([label, sample, cls]) => (
                <div key={label} className="grid grid-cols-[120px_1fr] items-baseline gap-4 py-2.5">
                  <Mono className="text-muted">{label}</Mono>
                  <span className={`truncate ${cls}`}>{sample}</span>
                </div>
              ))}
            </div>
          </Specimen>
          <div className="flex flex-col gap-8">
            <Specimen name="Radius">
              {(['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl'] as const).map((r) => (
                <div key={r} className="flex flex-col items-center gap-1.5">
                  <span className="size-14 border border-line-strong bg-well" style={{ borderRadius: `var(--radius-${r})` }} />
                  <Mono className="text-muted">{r}</Mono>
                </div>
              ))}
            </Specimen>
            <Specimen name="Elevation">
              <div className="flex flex-wrap gap-5 rounded-lg bg-canvas p-5">
                {['xs', 'tile', 'panel', 'button', 'pop', 'tooltip'].map((s) => (
                  <div key={s} className="flex flex-col items-center gap-1.5">
                    <span className="size-16 rounded-xl bg-surface" style={{ boxShadow: `var(--shadow-${s})` }} />
                    <Mono className="text-muted">{s}</Mono>
                  </div>
                ))}
              </div>
            </Specimen>
            <Specimen name="Focus ring" note="press Tab">
              <Button>Focusable</Button>
              <span className="text-small text-muted">2px ink outline, 2px offset, on every control.</span>
            </Specimen>
          </div>
        </Grid>
      </Section>

      {/* ---------------------------------------------------------- Buttons */}
      <Section id="buttons" title="Buttons">
        <Grid>
          <Specimen name="Button" note="primary · secondary · ghost · text">
            <Button variant="primary">
              <Download size={16} aria-hidden />
              Export
            </Button>
            <Button>
              <Copy size={16} aria-hidden />
              Copy as brief
            </Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="text">Not a match</Button>
            <Button variant="primary" disabled>
              Disabled
            </Button>
          </Specimen>
          <Specimen name="Button sizes" note="sm 32 · md 40 · lg 48">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg" variant="primary">
              Large
            </Button>
          </Specimen>
          <Specimen name="PlanToggleButton" note="pressed state">
            <PlanToggleButton added={added} onToggle={setAdded} addLabel="+ Add" />
            <PlanToggleButton
              added={!added}
              onToggle={(v) => setAdded(!v)}
              size="md"
              variant="primary"
              withIcon
              addLabel="Add to action plan"
              addedLabel="In action plan"
            />
          </Specimen>
          <Specimen name="IconButton" note="22 · 24 · 28 · 32, outline">
            {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
              <IconButton key={size} size={size} aria-label={`Remove (${size})`}>
                <X size={14} aria-hidden />
              </IconButton>
            ))}
            <IconButton variant="outline" aria-label="Search">
              <Search size={16} aria-hidden />
            </IconButton>
          </Specimen>
        </Grid>
      </Section>

      {/* --------------------------------------------------------- Status */}
      <Section id="status" title="Status and feedback">
        <Grid>
          <Specimen name="Pill" note="soft">
            {(['neutral', 'success', 'warning', 'danger', 'info', 'brand'] as const).map((t) => (
              <Pill key={t} tone={t}>
                {t}
              </Pill>
            ))}
          </Specimen>
          <Specimen name="Pill" note="outline · sizes">
            <Pill variant="outline">Badge</Pill>
            <Pill variant="outline" tone="brand">
              Brand
            </Pill>
            <Pill variant="outline" tone="warning">
              Warning
            </Pill>
            <Pill size="sm">Primary</Pill>
            <Pill size="lg" tone="warning">
              Ranking potential
            </Pill>
          </Specimen>
          <Specimen name="StatusChip" note="click to cycle">
            <StatusChip status={status} onStatusChange={setStatus} />
            <StatusChip status="done">
              <span className="tabular-nums">1</span>
            </StatusChip>
            <StatusChip status="in-progress">
              <span className="tabular-nums">2</span>
            </StatusChip>
          </Specimen>
          <Specimen name="Tooltip · InfoTip">
            <span className="inline-flex items-center gap-1.5 text-body text-ink-3">
              Authority score
              <InfoTip content="Strength of your backlink profile on a 0 to 100 scale" />
            </span>
            <Tooltip content="target.com/refrigerators/full-size/french-door" maxWidth={320}>
              <span tabIndex={0} className="font-mono text-caption text-muted">
                target.com/…/french-door
              </span>
            </Tooltip>
          </Specimen>
          <Specimen name="Avatar · AvatarStack">
            <Avatar initials="AJ" />
            <AvatarStack initials={['HD', 'L', 'A']} />
          </Specimen>
          <Specimen name="Truncate · SubText · Spinner">
            <div className="w-52">
              <Truncate>French door refrigerators with ice maker</Truncate>
              <SubText>Secondary line</SubText>
            </div>
            <Spinner />
          </Specimen>
        </Grid>
      </Section>

      {/* --------------------------------------------------------- Inputs */}
      <Section id="inputs" title="Inputs and selection">
        <Grid>
          <Specimen name="SegmentedControl">
            <SegmentedControl
              aria-label="Range"
              value={range}
              onValueChange={setRange}
              options={[
                { value: '6m', label: '6M' },
                { value: '1y', label: '1Y' },
                { value: '2y', label: '2Y' },
              ]}
            />
          </Specimen>
          <Specimen name="Switch">
            <Switch label="Exclude branded" checked={switchOn} onCheckedChange={setSwitchOn} />
            <Switch
              label='Exclude "Other"'
              labelAddon={<InfoTip content="Other covers pages we could not classify." />}
              checked={!switchOn}
              onCheckedChange={(v) => setSwitchOn(!v)}
            />
          </Specimen>
          <Specimen name="TextField" note="md 44 · sm 34">
            <TextField label="Site" hideLabel placeholder="Search sites" leadingIcon={<Search size={16} aria-hidden />} className="w-64" />
            <TextField label="Or paste a URL" hideLabel size="sm" placeholder="Or paste a URL" className="w-64" />
          </Specimen>
          <Specimen name="SelectableCard" note="compact">
            <div className="grid w-full grid-cols-2 gap-2">
              {['a', 'b'].map((id) => (
                <SelectableCard key={id} size="sm" showCheck selected={pick === id} onClick={() => setPick(id)}>
                  <span className="flex flex-col gap-1">
                    <span className="text-[13.5px] font-medium">Candidate {id.toUpperCase()}</span>
                    <Mono className="text-muted">bestbuy.com/site/{id}</Mono>
                  </span>
                </SelectableCard>
              ))}
            </div>
          </Specimen>
        </Grid>
      </Section>

      {/* ----------------------------------------------------- Navigation */}
      <Section id="navigation" title="Navigation">
        <Grid>
          <Specimen name="Sidebar" note="ProjectSwitcher · NavSection · NavItem · TreeNav">
            <div className="flex w-[264px] flex-col gap-5 rounded-2xl bg-canvas px-1 py-3">
              <ProjectSwitcher name={project.name} domain={project.domain} initials={project.initials} />
              <NavSection label="Analysis" aria-label="Example navigation">
                <NavItem href="#navigation" icon={<LayoutDashboard size={18} strokeWidth={1.6} aria-hidden />}>
                  Overview
                </NavItem>
                <NavItem href="#navigation" active icon={<ListTree size={18} strokeWidth={1.6} aria-hidden />}>
                  Categories
                </NavItem>
                <TreeNav
                  label="Example category tree"
                  nodes={categoryTree.slice(0, 2)}
                  selectedId="ref"
                  defaultExpandedIds={['appl']}
                  renderLink={(_, props) => <span {...props} />}
                />
                <NavItem href="#navigation" icon={<Users size={18} strokeWidth={1.6} aria-hidden />}>
                  Competitors
                </NavItem>
                <NavItem href="#navigation" count={8} icon={<ClipboardCheck size={18} strokeWidth={1.6} aria-hidden />}>
                  Action plan
                </NavItem>
              </NavSection>
            </div>
          </Specimen>
          <div className="flex flex-col gap-8">
            <Specimen name="Tabs">
              <Tabs value={tab} onValueChange={setTab} className="w-full">
                <TabsList aria-label="Example tabs">
                  <TabsTrigger value="a">Overview and structure</TabsTrigger>
                  <TabsTrigger value="b">Keywords</TabsTrigger>
                  <TabsTrigger value="c">Page audit</TabsTrigger>
                </TabsList>
                <TabsContent value="a" className="pt-4 text-small text-muted">Overview panel</TabsContent>
                <TabsContent value="b" className="pt-4 text-small text-muted">Keywords panel</TabsContent>
                <TabsContent value="c" className="pt-4 text-small text-muted">Audit panel</TabsContent>
              </Tabs>
            </Specimen>
            <Specimen name="Breadcrumb">
              <Breadcrumb>
                <BreadcrumbItem>Appliances</BreadcrumbItem>
                <BreadcrumbItem asChild>
                  <a href="#navigation">Refrigerators</a>
                </BreadcrumbItem>
                <BreadcrumbItem current>French door</BreadcrumbItem>
              </Breadcrumb>
            </Specimen>
            <Specimen name="PathCrumbs" note="default · onTint">
              <PathCrumbs parts={['Home', 'Appliances', 'Refrigeration', 'Refrigerators', 'French door']} />
              <div className="rounded-lg bg-info-wash p-3">
                <PathCrumbs variant="onTint" parts={['Home', 'Appliances', 'Refrigerators', 'French door']} />
              </div>
            </Specimen>
            <Specimen name="PageHeader" note="lg 44 · md 40">
              <div className="w-full rounded-xl border border-line-faint p-5">
                <PageHeader
                  size="md"
                  eyebrow="Target"
                  title="Action plan"
                  badge={<RankingStatusPill status="potential" size="lg" />}
                  actions={<Button variant="primary" size="sm">Export</Button>}
                />
              </div>
            </Specimen>
          </div>
        </Grid>
      </Section>

      {/* ------------------------------------------------------- Surfaces */}
      <Section id="surfaces" title="Surfaces">
        <Grid>
          <Specimen name="Card · CardHeader">
            <Card className="w-full">
              <CardHeader title="Subcategories" count={52} actions={<Button size="sm">Action</Button>} />
              <div className="border-t border-line-faint px-6 py-5 text-small text-muted">Card body</div>
            </Card>
          </Specimen>
          <Specimen name="Well · Tile">
            <Well columns={2} className="w-full">
              <Tile className="px-5 py-4 text-small">Tile</Tile>
              <Tile className="px-5 py-4 text-small">Tile</Tile>
            </Well>
          </Specimen>
          <Specimen name="Callout" note="warning · inline" className="col-span-full">
            <Callout
              tone="warning"
              className="w-full"
              icon={<TrendingDown size={16} className="text-warning-icon" aria-hidden />}
              addon={<Button variant="text">View referring domains</Button>}
            >
              Referring domains fell from 29K to 15.7K since July 2025.
            </Callout>
          </Specimen>
          <Specimen name="Callout" note="neutral · stacked">
            <Callout tone="neutral" title="Finding" className="w-full">
              All three competitors place it directly under Refrigerators.
            </Callout>
          </Specimen>
          <Specimen name="Callout" note="brand · with actions">
            <Callout
              tone="brand"
              title="Recommended breadcrumb"
              className="w-full"
              actions={<Button variant="primary" size="sm">Accept recommendation</Button>}
            >
              Move it directly under Refrigerators.
            </Callout>
          </Specimen>
          <Specimen name="SourceFooter" className="col-span-full">
            <SourceFooter className="w-full">Source: {project.source}</SourceFooter>
          </Specimen>
        </Grid>
      </Section>

      {/* ----------------------------------------------------------- Data */}
      <Section id="data" title="Data display">
        <Specimen name="StatTile" note="md with delta and SplitBar · lg · sm with sub">
          <Well columns={4} className="w-full">
            <StatTile label="Total traffic" value="465.3K" info="Monthly organic and paid traffic" delta={{ value: '+8.8%', direction: 'up' }}>
              <SplitBar
                segments={[
                  { key: 'o', label: 'Organic', percent: 85, color: chartPalette.brand },
                  { key: 'p', label: 'Paid', percent: 15, color: chartPalette.silver },
                ]}
              />
            </StatTile>
            <StatTile label="Organic keywords" value="172.9K" delta={{ value: '−9.2%', direction: 'down' }} />
            <StatTile size="lg" label="Actions" value="8" />
            <StatTile size="sm" label="Your traffic" value="4,880" sub="visits a month" info="Monthly organic visits" />
          </Well>
        </Specimen>
        <Specimen name="Table" note="header info · CellStack · row tones: selected, review, dim">
          <Card className="w-full">
            <Table minWidth={720}>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Page</TableHeaderCell>
                  <TableHeaderCell>Match</TableHeaderCell>
                  <TableHeaderCell align="right" info="Monthly organic visits">
                    Traffic
                  </TableHeaderCell>
                  <TableHeaderCell align="right">Gap</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow tone="selected">
                  <TableCell>
                    <CellStack primary="Target (you)" primaryClassName="font-semibold" secondary="target.com/refrigerators/french-door" monoSecondary />
                  </TableCell>
                  <TableCell>
                    <MatchPill state="yours" />
                  </TableCell>
                  <TableCell align="right">4,880</TableCell>
                  <TableCell align="right">—</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>
                    <CellStack primary="Walmart" secondary="walmart.com/browse/…/4044_90548_90791_1101429" monoSecondary />
                  </TableCell>
                  <TableCell>
                    <MatchPill state="auto" confidence={98} />
                  </TableCell>
                  <TableCell align="right">21,400</TableCell>
                  <TableCell align="right">
                    {'−'}16,520
                    <BarTrack value={16520} max={20000} size="sm" align="end" tone="muted" className="mt-2" />
                  </TableCell>
                </TableRow>
                <TableRow tone="review">
                  <TableCell>
                    <CellStack primary="Best Buy" secondary="bestbuy.com/site/…/abcat0901004.c" monoSecondary />
                  </TableCell>
                  <TableCell>
                    <MatchPill state="review" confidence={71} />
                  </TableCell>
                  <TableCell align="right">4,100</TableCell>
                  <TableCell align="right">+780</TableCell>
                </TableRow>
                <TableRow tone="dim">
                  <TableCell>
                    <CellStack primary="Best Buy" secondary="bestbuy.com/site/…/abcat0901005.c" monoSecondary />
                  </TableCell>
                  <TableCell>
                    <MatchPill state="rejected" />
                  </TableCell>
                  <TableCell align="right" strikeWhenDim>
                    15,300
                  </TableCell>
                  <TableCell align="right" strikeWhenDim>
                    {'−'}10,420
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Card>
        </Specimen>
        <Grid>
          <Specimen name="ListRow" note="with CheckIcon · trailing action">
            <Card className="w-full">
              <ListRow leading={<CheckIcon passed />} title="Indexable" trailing="Yes" />
              <ListRow leading={<CheckIcon passed={false} />} title="Title tag" description="Shorten to under 60 characters" trailing="71 characters" />
              <ListRow
                title={<Mono className="text-label text-ink">/refrigerators</Mono>}
                description="Anchor text: French door refrigerators"
                trailing={<Button size="sm">Add link</Button>}
              />
            </Card>
          </Specimen>
          <Specimen name="ListRow" note="selectable · CodeBlock">
            <Card className="w-full">
              {['CollectionPage', 'ItemList'].map((name) => (
                <ListRow
                  key={name}
                  title={<span className="font-mono font-medium">{name}</span>}
                  trailing={<ElementStatusPill status="missing" />}
                  selected={schema === name}
                  onSelect={() => setSchema(name)}
                />
              ))}
              <CodeBlock title={`${schema} markup`} code={`{\n  "@context": "https://schema.org",\n  "@type": "${schema}"\n}`} maxHeight={140} />
            </Card>
          </Specimen>
        </Grid>
      </Section>

      {/* ------------------------------------------------- Site comparison */}
      <Section id="comparison" title="Site comparison">
        <Grid>
          <Specimen name="siteColor · SiteDot · SiteName" note="client first, then competitors">
            <div className="flex flex-wrap gap-5">
              {['Target', 'Best Buy', 'Walmart'].map((s, i) => (
                <SiteName key={s} name={s} color={siteColor(i)} you={i === 0} />
              ))}
            </div>
          </Specimen>
          <Specimen name="SelectableStatTile" note="picks the chart's metric">
            <div className="grid grid-cols-2 gap-3">
              <SelectableStatTile
                label="Total traffic"
                value="179.2M"
                delta={{ value: '+8.8%', direction: 'up' }}
                info="Monthly organic and paid traffic"
                hint="View 24-month trend"
                selected={kpi === 'traffic'}
                onSelect={() => setKpi('traffic')}
              />
              <SelectableStatTile
                label="Organic keywords"
                value="28.6M"
                delta={{ value: '−9.2%', direction: 'down' }}
                info="Keywords you rank for in the top 100"
                hint="View 24-month trend"
                selected={kpi === 'keywords'}
                onSelect={() => setKpi('keywords')}
              />
            </div>
          </Specimen>
        </Grid>
        <Specimen name="SortableHeaderCell · SiteValueCell" note="winner tinted; click the gap header">
          <Card>
            <Table minWidth={720}>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Page</TableHeaderCell>
                  {['Target', 'Best Buy', 'Walmart'].map((s, i) => (
                    <TableHeaderCell key={s} align="right">
                      <SiteName name={s} color={siteColor(i)} />
                    </TableHeaderCell>
                  ))}
                  <SortableHeaderCell
                    align="right"
                    sort={gapSort}
                    onSort={() => setGapSort(gapSort === 'desc' ? 'asc' : 'desc')}
                  >
                    Traffic gap
                  </SortableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell>
                    <CellStack primary="French door refrigerators" secondary="Collection · french door refrigerator" />
                  </TableCell>
                  <SiteValueCell color={siteColor(0)} value="4,880" link={{ href: 'https://www.target.com/refrigerators/full-size/french-door', text: '/refrigerators/full-size/…', siteName: 'Target' }} />
                  <SiteValueCell color={siteColor(1)} value="15,300" link={{ href: 'https://www.bestbuy.com/site/refrigerators/french-door-refrigerators/abcat0901005.c', text: '/site/refrigerators/…', siteName: 'Best Buy' }} />
                  <SiteValueCell color={siteColor(2)} winner value="21,400" link={{ href: 'https://www.walmart.com/browse/appliances/french-door-refrigerators/4044_90548_90791_1101429', text: '/browse/appliances/…', siteName: 'Walmart' }} />
                  <TableCell align="right">
                    <CellStack primary="16,520" secondary="behind Walmart" />
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>
                    <CellStack primary="Smart French door refrigerators" secondary="Collection · smart french door refrigerator" />
                  </TableCell>
                  <SiteValueCell color={siteColor(0)} value="Not ranking" tone="danger" sub="/refrigerators/…/smart" />
                  <SiteValueCell color={siteColor(1)} value="No page" tone="empty" />
                  <SiteValueCell color={siteColor(2)} value="No data" tone="muted" sub="Not collected" />
                  <TableCell align="right">
                    <CellStack primary="No data" secondary="Walmart data missing" />
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Card>
        </Specimen>
        <Specimen name="CountTabs · RankingStatusDot · Select" note="arrow keys move between tabs">
          <CountTabs
            label="Page groups"
            value={group}
            onValueChange={setGroup}
            tabs={(['performing', 'potential', 'not-ranking', 'gap'] as const).map((s, i) => ({
              value: s,
              label: rankingStatusMeta[s].label,
              count: [4, 5, 4, 5][i]!,
              icon: <RankingStatusDot status={s} />,
            }))}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <TextField label="Filter pages" hideLabel size="sm" type="search" placeholder="Filter by page, URL or keyword" className="max-w-[360px] flex-[1_1_240px]" />
              <Select
                label="Page type"
                hideLabel
                value={pageType}
                onValueChange={setPageType}
                options={[
                  { value: 'all', label: 'All page types' },
                  { value: 'Collection', label: 'Collection' },
                  { value: 'Product', label: 'Product' },
                ]}
              />
            </div>
          </CountTabs>
        </Specimen>
        <Grid>
          <Specimen name="EmptyState" note="a whole section without data">
            <EmptyState title="No data for Garage refrigerators yet" aria-label="Empty state example">
              We show nothing rather than estimates. Comparisons appear here once the data is collected.
            </EmptyState>
          </Specimen>
          <Specimen name="EmptyState inline" note="in place of one chart">
            <EmptyState variant="inline" title="History not available" className="h-[180px]">
              We don&apos;t have 24 months of data for this metric, so no trend is drawn.
            </EmptyState>
          </Specimen>
        </Grid>
      </Section>

      {/* --------------------------------------------------------- Charts */}
      <Section id="charts" title="Charts">
        <Specimen name="LineChart · ChartLegend" note="hover, or focus and use arrow keys">
          <Card padding="md" className="flex w-full flex-col gap-5">
            <ChartLegend
              items={lineSeries}
              hiddenKeys={hidden}
              onToggle={(k) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]))}
            />
            <LineChart
              aria-label="Example monthly traffic"
              series={lineSeries.filter((s) => !hidden.includes(s.key))}
              labels={months.map((m) => m.long)}
              tickLabels={months.map((m) => m.short)}
              xTickStep={2}
              height={200}
              yMax={450}
              yTicks={[450, 300, 150, 0]}
              formatValue={(v) => `${v.toFixed(1)}K`}
              formatTick={(v) => (v ? `${v}K` : '0')}
            />
          </Card>
        </Specimen>
        <Grid cols={3}>
          <Specimen name="ComparisonBars">
            <ComparisonBars
              title="Organic traffic"
              className="w-full"
              rows={[
                { label: 'Target', value: 38.4, display: '38.4K', highlight: true },
                { label: 'Walmart', value: 118, display: '118.0K' },
                { label: 'Best Buy', value: 81, display: '81.0K' },
              ]}
            />
          </Specimen>
          <Specimen name="StackedBar">
            <StackedBar
              className="w-full"
              segments={[
                { key: 'c', label: 'Collection', value: 67, color: chartPalette.brand, textColor: 'var(--color-on-brand)' },
                { key: 'p', label: 'Product', value: 22, color: chartPalette.ink, textColor: 'var(--color-on-brand)' },
                { key: 'b', label: 'Blog', value: 11, color: chartPalette.stone, textColor: 'var(--color-ink)' },
              ]}
            />
          </Specimen>
          <Specimen name="ProgressBar · BarTrack">
            <div className="flex w-full flex-col gap-4">
              <ProgressBar
                segments={[
                  { key: 'd', label: 'Done', value: 1, color: chartPalette.success },
                  { key: 'p', label: 'In progress', value: 2, color: chartPalette.info },
                  { key: 't', label: 'To do', value: 5, color: chartPalette.track },
                ]}
              />
              <BarTrack value={60} max={100} />
            </div>
          </Specimen>
        </Grid>
      </Section>

      {/* ------------------------------------------------------- Patterns */}
      <Section id="patterns" title="Domain patterns">
        <Specimen name="Status pills" note="RankingStatusPill · ElementStatusPill · MatchPill · ActionTypePill">
          {(['performing', 'potential', 'not-ranking', 'gap'] as const).map((s) => (
            <RankingStatusPill key={s} status={s} />
          ))}
          {(['present', 'partial', 'missing'] as const).map((s) => (
            <ElementStatusPill key={s} status={s} />
          ))}
          <MatchPill state="confirmed" />
          <MatchPill state="changed" />
          {(['new-page', 'structure', 'page-fix'] as const).map((t) => (
            <ActionTypePill key={t} type={t} />
          ))}
        </Specimen>
        <Specimen name="BucketCard" note="filter toggle">
          <Well columns={4} className="w-full">
            {(
              [
                ['performing', 14, '41.2K'],
                ['potential', 23, '168.4K'],
                ['not-ranking', 9, '37.9K'],
                ['gap', 6, '14.6K'],
              ] as const
            ).map(([s, count, traffic]) => (
              <BucketCard
                key={s}
                status={s}
                count={count}
                traffic={traffic}
                info="How this bucket is defined"
                selected={bucket === s}
                onSelect={() => setBucket(bucket === s ? null : s)}
              />
            ))}
          </Well>
        </Specimen>
        <Grid>
          <Specimen name="ProposalCard">
            <div className="w-full">
              <ProposalCard
                name="36 inch French door refrigerators"
                url="/refrigerators/french-door/36-inch"
                need="Shoppers replacing a fridge in a fixed 36 inch opening."
                volume="12,100"
                competitors="Walmart, Best Buy"
                action={<PlanToggleButton added={added} onToggle={setAdded} />}
              />
            </div>
          </Specimen>
          <Specimen name="PathEditor">
            <div className="w-full rounded-lg border border-info-wash-line bg-info-wash p-4">
              <PathEditor value={levels} onChange={setLevels} />
            </div>
          </Specimen>
        </Grid>
        <Specimen name="PageMatchPicker">
          <div className="w-full">
            <PageMatchPicker
              title="Choose the right Best Buy page"
              candidates={[
                { id: '1', name: 'Counter Depth French Door', url: 'bestbuy.com/site/refrigerators/counter-depth-refrigerators/pcmcat367400050001.c', meta: '7,400 visits a month · avg. position 4.0' },
                { id: '2', name: '4 Door Refrigerators', url: 'bestbuy.com/site/refrigerators/4-door-refrigerators/pcmcat1488992116632.c', meta: '3,900 visits a month · avg. position 5.2' },
                { id: '3', name: 'French Door with Ice Maker', url: 'bestbuy.com/site/refrigerators/french-door-ice-maker/pcmcat1601234567890.c', meta: '2,100 visits a month · avg. position 7.3' },
              ]}
              onUse={() => {}}
              onCancel={() => {}}
            />
          </div>
        </Specimen>
      </Section>
    </>
  );
}

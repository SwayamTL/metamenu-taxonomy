import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ClipboardCheck,
  Download,
  LayoutDashboard,
  ListTree,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AppShell } from './AppShell';
import { NavItem, NavSection, ProjectSwitcher, SidebarBrand } from './Sidebar';
import { TreeNav, type TreeNavNode } from './TreeNav';
import { PageHeader } from './PageHeader';
import { Card, CardHeader, Tile, Well } from './Card';
import { Callout } from './Callout';
import { SourceFooter } from './SourceFooter';
import { EmptyState } from './EmptyState';
import { Button } from '../primitives/Button';
import { Pill } from '../primitives/Pill';
import { Switch } from '../primitives/Switch';
import { Breadcrumb, BreadcrumbItem } from '../primitives/Breadcrumb';
import { PathCrumbs } from '../primitives/PathCrumbs';
import { Mono } from '../primitives/Code';

const meta: Meta = {
  title: 'Layout/Page structure',
  component: AppShell,
  subcomponents: {
    SidebarBrand,
    ProjectSwitcher,
    NavSection,
    NavItem,
    TreeNav,
    PageHeader,
    Card,
    CardHeader,
    Well,
    Tile,
    Callout,
    SourceFooter,
  },
};
export default meta;

const tree: TreeNavNode[] = [
  {
    id: 'appl',
    label: 'Appliances',
    meta: '214',
    children: [
      {
        id: 'ref',
        label: 'Refrigerators',
        meta: '52',
        href: '#',
        children: [
          { id: 'fd', label: 'French door', href: '#' },
          { id: 'cd', label: 'Counter depth', href: '#' },
          { id: 'gar', label: 'Garage', gap: true, href: '#' },
          { id: 'ret', label: 'Retro', placement: 'added', href: '#' },
          { id: 'pr', label: 'Panel ready', placement: 'moved', href: '#' },
        ],
      },
      { id: 'cook', label: 'Cooking', meta: '64', children: [{ id: 'rng', label: 'Ranges' }] },
    ],
  },
  { id: 'out', label: 'Outdoor', meta: '46', children: [{ id: 'gr', label: 'Grills' }] },
];

function DemoSidebar({ withTree }: { withTree?: boolean }) {
  const [gaps, setGaps] = useState(true);
  const visible = (nodes: TreeNavNode[]): TreeNavNode[] =>
    nodes
      .filter((n) => gaps || !n.gap)
      .map((n) => (n.children ? { ...n, children: visible(n.children) } : n));
  return (
    <>
      <SidebarBrand>
        <span className="text-heading font-semibold tracking-heading">Metamenu</span>
      </SidebarBrand>
      <ProjectSwitcher name="AJ Madison" domain="ajmadison.com" initials="AJ" />
      <NavSection label="Analysis">
        <NavItem href="#" icon={<LayoutDashboard size={18} strokeWidth={1.6} aria-hidden />}>
          Overview
        </NavItem>
        <NavItem
          href="#"
          active={withTree}
          icon={<ListTree size={18} strokeWidth={1.6} aria-hidden />}
        >
          Categories
        </NavItem>
        {withTree && (
          <TreeNav
            label="Category tree"
            nodes={visible(tree)}
            selectedId="ref"
            defaultExpandedIds={['appl', 'ref']}
            header={
              <>
                From PIM export, 14 Nov<span className="tabular-nums">298</span>
              </>
            }
            footer={
              <Switch
                label="Show content gaps"
                spread
                checked={gaps}
                onCheckedChange={setGaps}
                className="w-full text-label text-ink-4"
              />
            }
          />
        )}
        <NavItem href="#" icon={<Users size={18} strokeWidth={1.6} aria-hidden />}>
          Competitors
        </NavItem>
        <NavItem
          href="#"
          active={!withTree}
          count={8}
          icon={<ClipboardCheck size={18} strokeWidth={1.6} aria-hidden />}
        >
          Action plan
        </NavItem>
      </NavSection>
    </>
  );
}

export const Shell: StoryObj = {
  parameters: { bare: true },
  render: () => (
    <AppShell sidebar={<DemoSidebar withTree />}>
      <PageHeader
        eyebrow={
          <Breadcrumb>
            <BreadcrumbItem>Appliances</BreadcrumbItem>
            <BreadcrumbItem>Refrigerators</BreadcrumbItem>
          </Breadcrumb>
        }
        title="Refrigerators"
        actions={
          <Button variant="primary">
            <Download size={16} aria-hidden />
            Export
          </Button>
        }
      />
      <Card padding="lg">Card content</Card>
      <SourceFooter>Source: DataForSEO, Nov 2026</SourceFooter>
    </AppShell>
  ),
};

export const Headers: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Action plan"
        eyebrow="AJ Madison"
        actions={<Button variant="primary">Export CSV</Button>}
      />
      <PageHeader
        size="md"
        title="French door refrigerators"
        badge={
          <Pill tone="warning" size="lg">
            Ranking potential
          </Pill>
        }
        eyebrow={
          <Breadcrumb>
            <BreadcrumbItem>Appliances</BreadcrumbItem>
            <BreadcrumbItem>Refrigerators</BreadcrumbItem>
          </Breadcrumb>
        }
      />
      <PageHeader
        size="md"
        title="Page audit"
        subtitle={
          <Mono className="text-small text-ink-4">ajmadison.com/refrigerators/french-door</Mono>
        }
      />
    </div>
  ),
};

export const Surfaces: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader title="Subcategories" count={52} actions={<Button size="sm">Action</Button>} />
        <div className="border-t border-line-faint px-6 py-5 text-body text-muted">Card body</div>
      </Card>
      <Card padding="md">
        <CardHeader
          inset={false}
          size="md"
          title="Your page vs. competitor pages"
          description="We matched the closest page on each competitor's site."
          actions={<Pill tone="warning">1 match to review</Pill>}
        />
      </Card>
      <Well columns={4}>
        {['Actions', 'New pages', 'Structure changes', 'Page fixes'].map((label, i) => (
          <Tile key={label} className="flex flex-col gap-4 px-5 py-[18px]">
            <span className="text-small text-ink-3">{label}</span>
            <span className="text-metric-lg font-medium tracking-metric tabular-nums">
              {[8, 3, 2, 3][i]}
            </span>
          </Tile>
        ))}
      </Well>
    </div>
  ),
};

export const Callouts: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Callout
        tone="warning"
        icon={<TrendingUp size={16} className="text-warning-icon" aria-hidden />}
        addon={<Button variant="text">View referring domains</Button>}
      >
        Referring domains fell from 29K to 15.7K since July 2025.
      </Callout>
      <Callout tone="neutral" title="Finding">
        Your page sits under Refrigeration and Full size. All three competitors place it directly
        under Refrigerators.
      </Callout>
      <Callout
        tone="brand"
        title="Recommended breadcrumb"
        actions={
          <>
            <Button variant="primary" size="sm">
              Accept recommendation
            </Button>
            <Button size="sm">Suggest a different breadcrumb</Button>
          </>
        }
      >
        <span>
          Move French door refrigerators directly under Refrigerators and redirect the old URL.
        </span>
        <PathCrumbs
          variant="onTint"
          parts={['Home', 'Appliances', 'Refrigerators', 'French door refrigerators']}
        />
      </Callout>
    </div>
  ),
};

export const EmptyStates: StoryObj = {
  render: () => (
    <div className="flex w-[760px] flex-col gap-6">
      <EmptyState title="No data for Garage refrigerators yet" aria-label="No data">
        We don&apos;t have traffic or page counts for this category, so we show nothing rather than
        estimates. Comparisons appear here once the data is collected.
      </EmptyState>
      <EmptyState variant="inline" title="History not available" className="h-[288px]">
        We don&apos;t have 24 months of data for this metric, so no trend is drawn.
      </EmptyState>
    </div>
  ),
};

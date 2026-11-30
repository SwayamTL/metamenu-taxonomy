import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { ClipboardCheck, LayoutDashboard, ListTree, Palette, Users } from 'lucide-react';
import {
  AppShell,
  NavItem,
  NavSection,
  ProjectSwitcher,
  SidebarBrand,
  Switch,
  TreeNav,
  type TreeNavNode,
} from '@metamenu/ui';
import { categoryTree, project, routes } from '../mocks/project';

const iconProps = { size: 18, strokeWidth: 1.6, 'aria-hidden': true } as const;

function withoutGaps(nodes: TreeNavNode[]): TreeNavNode[] {
  return nodes
    .filter((n) => !n.gap)
    .map((n) => (n.children ? { ...n, children: withoutGaps(n.children) } : n));
}

/** Which tree node is current for a route, if the route sits in the category tree. */
function treeSelection(pathname: string): string | null {
  if (pathname.startsWith('/categories')) return 'ref';
  if (pathname.startsWith('/subcategories') || pathname.startsWith('/audit')) return 'fd';
  return null;
}

export function AppLayout() {
  const { pathname } = useLocation();
  const [showGaps, setShowGaps] = useState(true);
  const [expanded, setExpanded] = useState(['appl', 'ref']);
  const selected = treeSelection(pathname);
  const nodes = useMemo(() => (showGaps ? categoryTree : withoutGaps(categoryTree)), [showGaps]);

  const sidebar = (
    <>
      <SidebarBrand>
        <Link to={routes.overview} className="text-heading font-semibold tracking-heading">
          Metamenu
        </Link>
      </SidebarBrand>
      <ProjectSwitcher name={project.name} domain={project.domain} initials={project.initials} />
      <NavSection label="Analysis">
        <NavItem asChild icon={<LayoutDashboard {...iconProps} />}>
          <NavLink to={routes.overview} end>
            Overview
          </NavLink>
        </NavItem>
        {/* Categories stays active on every page inside the tree. */}
        <NavItem asChild active={!!selected} icon={<ListTree {...iconProps} />}>
          <Link to={routes.category()}>Categories</Link>
        </NavItem>
        {selected && (
          <TreeNav
            label="Category tree"
            nodes={nodes}
            selectedId={selected}
            expandedIds={expanded}
            onExpandedChange={setExpanded}
            renderLink={(node, props) => <Link to={node.href ?? routes.category()} {...props} />}
            header={
              <>
                From PIM export, 14 Nov<span className="tabular-nums">298</span>
              </>
            }
            footer={
              <Switch
                label="Show content gaps"
                spread
                checked={showGaps}
                onCheckedChange={setShowGaps}
                className="w-full text-label text-ink-4"
              />
            }
          />
        )}
        <NavItem asChild icon={<Users {...iconProps} />}>
          <NavLink to={routes.competitors}>Competitors</NavLink>
        </NavItem>
        <NavItem asChild icon={<ClipboardCheck {...iconProps} />} count={project.planCount}>
          <NavLink to={routes.plan}>Action plan</NavLink>
        </NavItem>
      </NavSection>
      <NavSection label="Library">
        <NavItem asChild icon={<Palette {...iconProps} />}>
          <NavLink to={routes.designSystem}>Design system</NavLink>
        </NavItem>
      </NavSection>
    </>
  );

  return (
    <AppShell sidebar={sidebar}>
      <Outlet />
    </AppShell>
  );
}

import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { ClipboardCheck, LayoutDashboard, ListTree, Users } from 'lucide-react';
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
import { project as mockProject, routes } from '../mocks/project';
import { ProjectContext, useApi } from '../api/client';
import type { Project, SubcategoryNode } from '../api/types';
import logoUrl from '../assets/metamenu-logo.svg';

const iconProps = { size: 18, strokeWidth: 1.6, 'aria-hidden': true } as const;

/** Siblings in the order the reader sees them: by the shown label, not the internal name. */
const byLabel = (a: TreeNavNode, b: TreeNavNode) => String(a.label).localeCompare(String(b.label));

/**
 * The tree with the content gaps switched off: no gaps (the "gap" status) and no nodes we propose
 * (source ai / human, dashed ring). A hidden node's children move up to its parent, so a child
 * that is not a gap (Mini Refrigerators under the gap Refrigerators) stays, sorted in among its new siblings.
 */
function withoutGaps(nodes: TreeNavNode[]): TreeNavNode[] {
  return nodes
    .flatMap((n) => {
      const children = n.children && withoutGaps(n.children);
      if (n.gap || n.placement === 'added') return children ?? [];
      if (!children) return [n];
      return [{ ...n, children, meta: children.length ? String(children.length) : undefined }];
    })
    .sort(byLabel);
}

const nodeId = (id: number) => `sub-${id}`;

/**
 * The project's subcategories as a nav tree. Content gaps (the "gap" status) are italic;
 * nodes we propose (source ai / human) get placement "added": a dashed ring.
 */
function buildTree(nodes: SubcategoryNode[], clientName: string): TreeNavNode[] {
  const children = new Map<number, SubcategoryNode[]>();
  for (const n of nodes) {
    if (n.parent_id !== null) children.set(n.parent_id, [...(children.get(n.parent_id) ?? []), n]);
  }
  const toNav = (n: SubcategoryNode): TreeNavNode => {
    const kids = children.get(n.id);
    return {
      id: nodeId(n.id),
      label: n.display_name,
      gap: n.status === 'gap',
      // Our proposals (dashed ring) and client nodes under another parent than on the client's site (solid ring).
      ...(n.placement !== 'same' && {
        placement: n.placement,
        placementLabel:
          n.placement === 'added'
            ? `Not on ${clientName}'s site: added by Metamenu`
            : `On ${clientName}'s site, under another parent`,
      }),
      // The root opens the Categories page, every other node its Subcategory page.
      href: n.level === 0 ? routes.category() : routes.subcategory(n.id),
      ...(kids && { meta: String(kids.length), children: kids.map(toNav).sort(byLabel) }),
    };
  };
  return nodes.filter((n) => n.level === 0).map(toNav);
}

/** Which tree node is current for a route, if the route sits in the category tree. */
function treeSelection(pathname: string, rootId: number | undefined): string | null {
  const cat = /^\/categories\/(\d+)/.exec(pathname);
  if (cat) return nodeId(Number(cat[1]));
  if (pathname.startsWith('/categories')) return rootId ? nodeId(rootId) : 'root';
  const sub = /^\/subcategories\/(\d+)/.exec(pathname);
  if (sub) return nodeId(Number(sub[1]));
  if (pathname.startsWith('/subcategories') || pathname.startsWith('/audit')) return 'none';
  return null;
}

export function AppLayout() {
  const { pathname } = useLocation();
  const [showGaps, setShowGaps] = useState(true);
  const projects = useApi<Project[]>('/projects');
  const project = projects.data?.[0] ?? null; // one project today; the switcher picks later
  const subcategories = useApi<SubcategoryNode[]>(
    project && `/projects/${project.id}/subcategories`,
  );
  const clientName = project?.client.name ?? 'the client';
  const tree = useMemo(
    () => buildTree(subcategories.data ?? [], clientName),
    [subcategories.data, clientName],
  );
  const [expanded, setExpanded] = useState<string[] | null>(null); // null = root open
  const selected = treeSelection(pathname, project?.root_subcategory.id);
  const nodes = useMemo(() => (showGaps ? tree : withoutGaps(tree)), [showGaps, tree]);
  // The client's own types and groups, without the root; proposals aren't counted.
  const subcategoryCount =
    (subcategories.data?.filter((n) => n.source === 'client_site').length ?? 1) - 1;

  const sidebar = (
    <>
      <SidebarBrand>
        <Link to={routes.overview}>
          <img src={logoUrl} alt="Metamenu" width={139} height={24} className="block h-6 w-auto" />
        </Link>
      </SidebarBrand>
      <ProjectSwitcher
        name={project?.client.name ?? 'Loading…'}
        domain={project?.client.domain_name ?? ''}
        initials={project?.client.name.slice(0, 2).toUpperCase() ?? ''}
      />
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
            expandedIds={expanded ?? (project ? [nodeId(project.root_subcategory.id)] : [])}
            onExpandedChange={setExpanded}
            renderLink={(node, props) => <Link to={node.href ?? routes.category()} {...props} />}
            header={
              <>
                {project ? `${project.client.name} product types` : 'Loading…'}
                <span className="tabular-nums">{subcategoryCount > 0 ? subcategoryCount : ''}</span>
              </>
            }
            footer={
              <div className="flex w-full flex-col">
                <Switch
                  label="Show content gaps"
                  spread
                  checked={showGaps}
                  onCheckedChange={setShowGaps}
                  className="w-full text-label text-ink-4"
                />
                <p className="mt-1 flex items-center gap-1.5 text-caption text-muted">
                  <span
                    aria-hidden
                    className="inline-block size-2 shrink-0 rounded-full border border-dashed border-muted"
                  />
                  Not on {clientName}&apos;s site
                </p>
              </div>
            }
          />
        )}
        <NavItem asChild icon={<Users {...iconProps} />}>
          <NavLink to={routes.competitors}>Competitors</NavLink>
        </NavItem>
        <NavItem asChild icon={<ClipboardCheck {...iconProps} />} count={mockProject.planCount}>
          <NavLink to={routes.plan}>Action plan</NavLink>
        </NavItem>
      </NavSection>
    </>
  );

  return (
    <ProjectContext.Provider value={project}>
      <AppShell sidebar={sidebar}>
        <Outlet />
      </AppShell>
    </ProjectContext.Provider>
  );
}

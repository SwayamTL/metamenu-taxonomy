import { useMemo } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, LayoutDashboard, ListTree, Users } from 'lucide-react';
import {
  AppShell,
  Callout,
  NavItem,
  NavSection,
  PageHeader,
  ProjectSwitcher,
  SidebarBrand,
  Switch,
  TreeNav,
  type TreeNavNode,
} from '@metamenu/ui';
import { isNotFound } from '../api/client';
import { projectQueries } from '../api/queries';
import type { SubcategoryNode } from '../api/types';
import { nodeHref, paths, type Links } from '../app/paths';
import { usePrefetchProps } from '../app/prefetch';
import { useLinks, useProjectId } from '../app/project';
import { NavigationProgress } from '../components/NavigationProgress';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { useLocalPref } from '../lib/localPref';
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
      return [{ ...n, children }];
    })
    .sort(byLabel);
}

const nodeId = (id: number) => `sub-${id}`;

/** The subcategory a tree link opens, or null when it opens Categories (the root). */
const subcategoryIdOf = (href: string | undefined): number | null => {
  const m = /\/subcategories\/(\d+)$/.exec(href ?? '');
  return m ? Number(m[1]) : null;
};

/**
 * The project's subcategories as a nav tree. Content gaps (the "gap" status) are italic;
 * nodes we propose (source ai / human) get placement "added": a dashed ring.
 */
function buildTree(nodes: SubcategoryNode[], clientName: string, links: Links): TreeNavNode[] {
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
      // The root opens All categories, a category its Category page, every other node its Subcategory page.
      href: nodeHref(links, n),
      ...(kids && { children: kids.map(toNav).sort(byLabel) }),
    };
  };
  return nodes.filter((n) => n.level === 0).map(toNav);
}

/** Which tree node is current for a route (path inside the project), if it sits in the category tree. */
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
  const projectId = useProjectId();
  const links = useLinks();
  const valid = !Number.isNaN(projectId);
  const prefetchProps = usePrefetchProps();

  const project = useQuery({ ...projectQueries.detail(projectId), enabled: valid });
  const subcategories = useQuery({ ...projectQueries.tree(projectId), enabled: valid });
  // Only the count: the sidebar re-renders when the number changes, not on every refetch.
  const planCount = useQuery({
    ...projectQueries.planItems(projectId),
    enabled: valid,
    select: (items) => items.length,
  });

  const [showGaps, setShowGaps] = useLocalPref('sidebar.showGaps', true);
  // null = only the root open.
  const [expanded, setExpanded] = useLocalPref<string[] | null>(
    `sidebar.expanded.${projectId}`,
    null,
  );

  const client = project.data?.client;
  const clientName = client?.name ?? 'the client';
  const tree = useMemo(
    () => buildTree(subcategories.data ?? [], clientName, links),
    [subcategories.data, clientName, links],
  );
  const nodes = useMemo(() => (showGaps ? tree : withoutGaps(tree)), [showGaps, tree]);
  const inProject = pathname.slice(paths.overview(projectId).length) || '/';
  const selected = treeSelection(inProject, project.data?.root_subcategory.id);
  // The product types (the taxonomy's leaves with a type id: 283 for Baby). A tree without type ids counts the
  // client's own types and groups, without the root. Proposals are never counted.
  const own = subcategories.data?.filter((n) => n.source === 'client_site') ?? [];
  const types = own.filter((n) => n.product_type_id !== null).length;
  const subcategoryCount = types > 0 ? types : own.length - 1;

  const sidebar = (
    <>
      <SidebarBrand>
        <Link to={links.overview()}>
          <img src={logoUrl} alt="Metamenu" width={139} height={24} className="block h-6 w-auto" />
        </Link>
      </SidebarBrand>
      <ProjectSwitcher
        name={client?.name ?? 'Loading…'}
        domain={client?.domain_name ?? ''}
        initials={client?.name.slice(0, 2).toUpperCase() ?? ''}
      />
      <NavSection label="Analysis">
        <NavItem asChild icon={<LayoutDashboard {...iconProps} />}>
          <NavLink to={links.overview()} end {...prefetchProps('overview')}>
            Overview
          </NavLink>
        </NavItem>
        {/* Categories stays active on every page inside the tree. */}
        <NavItem asChild active={!!selected} icon={<ListTree {...iconProps} />}>
          <Link to={links.categories()} {...prefetchProps('categories')}>
            Categories
          </Link>
        </NavItem>
        {selected && subcategories.error && (
          <p className="px-3 text-small text-muted">
            Couldn&apos;t load the category tree.{' '}
            <button
              type="button"
              className="cursor-pointer text-ink underline"
              onClick={() => void subcategories.refetch()}
            >
              Try again
            </button>
          </p>
        )}
        {selected && !subcategories.error && (
          <TreeNav
            label="Category tree"
            nodes={nodes}
            selectedId={selected}
            expandedIds={
              expanded ?? (project.data ? [nodeId(project.data.root_subcategory.id)] : [])
            }
            onExpandedChange={setExpanded}
            renderLink={(node, props) => (
              <Link
                to={node.href ?? links.category()}
                {...props}
                {...(subcategoryIdOf(node.href) !== null
                  ? prefetchProps('subcategory', subcategoryIdOf(node.href)!)
                  : prefetchProps('category'))}
              />
            )}
            header={
              <>
                {client ? `${client.name} product types` : 'Loading…'}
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
          <NavLink to={links.competitors()} {...prefetchProps('competitors')}>
            Competitors
          </NavLink>
        </NavItem>
        <NavItem
          asChild
          icon={<ClipboardCheck {...iconProps} />}
          count={planCount.data ? planCount.data : undefined}
        >
          <NavLink to={links.plan()} {...prefetchProps('plan')}>
            Action plan
          </NavLink>
        </NavItem>
      </NavSection>
    </>
  );

  let content;
  if (!valid || (project.error && isNotFound(project.error))) {
    content = (
      <>
        <PageHeader title="Project not found" />
        <Callout tone="warning" title="There's no project at this address">
          <Link to={paths.root} className="underline">
            Open your first project
          </Link>
        </Callout>
      </>
    );
  } else if (project.error) {
    content = (
      <QueryError
        title="Couldn't load this project"
        error={project.error}
        onRetry={() => void project.refetch()}
      />
    );
  } else if (!project.data) {
    content = <PageSkeleton label="Loading the project" />;
  } else {
    content = <Outlet />;
  }

  return (
    <>
      <NavigationProgress />
      <AppShell sidebar={sidebar}>{content}</AppShell>
      <ScrollRestoration />
    </>
  );
}

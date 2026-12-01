import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../lib/cn';

export interface TreeNavNode {
  id: string;
  label: string;
  /** Right-aligned detail, e.g. a page count. Gap nodes show "Gap" by default. */
  meta?: ReactNode;
  /** A content gap: competitors have this category and you don't. Rendered italic. */
  gap?: boolean;
  /**
   * How the node compares with the site's own menu. `added`: the site has no such page (a node we propose),
   * shown with a dashed ring. `moved`: the site has the page under another parent, shown with a solid ring.
   */
  placement?: 'added' | 'moved';
  /** Text for the placement ring's tooltip and screen readers. Defaults to a generic sentence. */
  placementLabel?: string;
  href?: string;
  children?: TreeNavNode[];
}

export interface TreeNavLinkProps {
  className: string;
  tabIndex: -1;
  'aria-current'?: 'page';
  children: ReactNode;
}

export interface TreeNavProps {
  nodes: TreeNavNode[];
  /** Accessible name of the tree. */
  label: string;
  selectedId?: string;
  /** Controlled expanded node ids. */
  expandedIds?: string[];
  defaultExpandedIds?: string[];
  onExpandedChange?: (ids: string[]) => void;
  /** Render each node's link, e.g. with a router `Link`. Defaults to `<a href>`. */
  renderLink?: (node: TreeNavNode, props: TreeNavLinkProps) => ReactNode;
  /** Shown above the nodes, e.g. data source and count. */
  header?: ReactNode;
  /** Shown below the nodes, e.g. a "Show content gaps" switch. */
  footer?: ReactNode;
  className?: string;
}

interface VisibleNode {
  node: TreeNavNode;
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
  expanded: boolean;
}

function flatten(nodes: TreeNavNode[], expanded: Set<string>): VisibleNode[] {
  const out: VisibleNode[] = [];
  const walk = (list: TreeNavNode[], depth: number, parentId: string | null) => {
    for (const node of list) {
      const hasChildren = !!node.children?.length;
      const isOpen = hasChildren && expanded.has(node.id);
      out.push({ node, depth, parentId, hasChildren, expanded: isOpen });
      if (isOpen) walk(node.children!, depth + 1, node.id);
    }
  };
  walk(nodes, 0, null);
  return out;
}

/**
 * Category tree for the sidebar (`.tree` / `.node`). Implements the WAI-ARIA tree
 * pattern: one tab stop, arrows to move, Right/Left to expand/collapse, Enter to open.
 */
export function TreeNav({
  nodes,
  label,
  selectedId,
  expandedIds,
  defaultExpandedIds = [],
  onExpandedChange,
  renderLink,
  header,
  footer,
  className,
}: TreeNavProps) {
  const [innerExpanded, setInnerExpanded] = useState<string[]>(defaultExpandedIds);
  const expandedList = expandedIds ?? innerExpanded;
  const expanded = useMemo(() => new Set(expandedList), [expandedList]);
  const visible = useMemo(() => flatten(nodes, expanded), [nodes, expanded]);

  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  // The single tab stop: last focused row, else the selected row, else the first row.
  const tabStopId =
    (focusedId && visible.some((v) => v.node.id === focusedId) && focusedId) ||
    (selectedId && visible.some((v) => v.node.id === selectedId) && selectedId) ||
    visible[0]?.node.id;

  const setExpanded = useCallback(
    (id: string, open: boolean) => {
      const next = new Set(expandedList);
      if (open) next.add(id);
      else next.delete(id);
      const ids = [...next];
      if (expandedIds === undefined) setInnerExpanded(ids);
      onExpandedChange?.(ids);
    },
    [expandedList, expandedIds, onExpandedChange],
  );

  const focusRow = (id: string | null | undefined) => {
    if (!id) return;
    setFocusedId(id);
    rowRefs.current.get(id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = visible.findIndex((v) => v.node.id === focusedId);
    const current = visible[index];
    if (!current) return;
    let handled = true;
    switch (event.key) {
      case 'ArrowDown':
        focusRow(visible[index + 1]?.node.id);
        break;
      case 'ArrowUp':
        focusRow(visible[index - 1]?.node.id);
        break;
      case 'Home':
        focusRow(visible[0]?.node.id);
        break;
      case 'End':
        focusRow(visible[visible.length - 1]?.node.id);
        break;
      case 'ArrowRight':
        if (current.hasChildren && !current.expanded) setExpanded(current.node.id, true);
        else if (current.expanded) focusRow(visible[index + 1]?.node.id);
        break;
      case 'ArrowLeft':
        if (current.expanded) setExpanded(current.node.id, false);
        else focusRow(current.parentId);
        break;
      case 'Enter': {
        const link = rowRefs.current.get(current.node.id)?.querySelector('a');
        if (link) link.click();
        else if (current.hasChildren) setExpanded(current.node.id, !current.expanded);
        break;
      }
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  };

  return (
    // The header and footer sit outside role="tree": a tree may only contain tree items.
    <div
      className={cn(
        'mt-0.5 mb-2 ml-[21px] flex flex-col gap-px border-l border-chart-axis pl-2',
        className,
      )}
    >
      {header && (
        <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-1.5 text-caption text-muted">
          {header}
        </div>
      )}
      <div role="tree" aria-label={label} onKeyDown={onKeyDown} className="flex flex-col gap-px">
        {visible.map(({ node, depth, hasChildren, expanded: isOpen }) => {
          const selected = node.id === selectedId;
          const linkClass = cn(
            'flex min-w-0 flex-1 items-center py-1.5 text-small text-ink-3',
            selected && 'font-medium text-ink',
            node.gap && 'italic text-muted',
          );
          // Italic glyphs overhang their box; pad so `truncate` doesn't clip the last letter.
          const placementText =
            node.placementLabel ??
            (node.placement === 'added' ? 'Not on your site yet' : 'In another place on your site');
          const labelEl = (
            <>
              <span className={cn('truncate', node.gap && 'pr-1')}>{node.label}</span>
              {node.placement && (
                <span
                  title={placementText}
                  className={cn(
                    'ml-1.5 inline-block size-2 shrink-0 rounded-full border border-muted',
                    node.placement === 'added' ? 'border-dashed' : 'border-solid bg-sunken',
                  )}
                >
                  <span className="sr-only">({placementText})</span>
                </span>
              )}
            </>
          );
          const linkProps: TreeNavLinkProps = {
            className: linkClass,
            tabIndex: -1,
            'aria-current': selected ? 'page' : undefined,
            children: labelEl,
          };
          const meta = node.meta ?? (node.gap ? 'Gap' : undefined);
          return (
            <div
              key={node.id}
              ref={(el) => {
                if (el) rowRefs.current.set(node.id, el);
                else rowRefs.current.delete(node.id);
              }}
              role="treeitem"
              aria-level={depth + 1}
              aria-expanded={hasChildren ? isOpen : undefined}
              aria-selected={selected}
              tabIndex={node.id === tabStopId ? 0 : -1}
              onFocus={(e) => {
                if (e.target === e.currentTarget) setFocusedId(node.id);
              }}
              style={{ paddingLeft: depth * 12 }}
              className={cn(
                'box-border flex min-h-8 items-center gap-0.5 rounded-sm pr-2 outline-offset-0',
                'hover:bg-sunken',
                selected && 'bg-surface shadow-[0_0_0_1px_var(--color-line)] hover:bg-surface',
              )}
            >
              {hasChildren ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${node.label}`}
                  onClick={() => setExpanded(node.id, !isOpen)}
                  className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:text-ink"
                >
                  <ChevronRight
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden
                    className={cn('transition-transform', isOpen && 'rotate-90')}
                  />
                </button>
              ) : (
                <span className="w-6 shrink-0" aria-hidden />
              )}
              {renderLink ? (
                renderLink(node, linkProps)
              ) : node.href ? (
                <a href={node.href} {...linkProps} />
              ) : (
                <span className={linkClass}>{labelEl}</span>
              )}
              {meta !== undefined && (
                <span className="text-caption whitespace-nowrap text-muted tabular-nums">
                  {meta}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {footer && (
        <div className="flex items-center justify-between gap-2.5 px-2 pt-2 pb-1 text-label text-ink-4">
          {footer}
        </div>
      )}
    </div>
  );
}

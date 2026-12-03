import { useMemo, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Copy, Download, X } from 'lucide-react';
import {
  ActionTypePill,
  Button,
  Card,
  CardHeader,
  CellStack,
  EmptyState,
  IconButton,
  PageHeader,
  ProgressBar,
  SegmentedControl,
  StatTile,
  StatusChip,
  SubText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  TextField,
  Tile,
  Truncate,
  Well,
  chartPalette,
  formatNumber,
  type ActionType,
} from '@metamenu/ui';
import { useRemovePlanItem, useUpdatePlanItem } from '../api/mutations';
import { projectQueries } from '../api/queries';
import type { PlanItem, Project, SubcategoryNode } from '../api/types';
import { usePrefetchProps } from '../app/prefetch';
import { nodeHref, nodeScreen } from '../app/paths';
import { useLinks, useProject, useProjectId } from '../app/project';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { compareRow, projectSites, topCompetitor } from '../domain/compare';
import { actionTypeOf, apiStatus, workStatusOf } from '../domain/plan';
import { enumParam, useUrlState } from '../lib/urlState';

type Filter = 'all' | ActionType;
const filterParam = enumParam<Filter>(['all', 'new-page', 'structure', 'page-fix']);

export function ActionPlanPage() {
  const projectId = useProjectId();
  const project = useProject();
  // The sidebar keeps the plan items in cache; the tree gives names and the live opportunity.
  const items = useQuery(projectQueries.planItems(projectId));
  const tree = useQuery(projectQueries.tree(projectId));

  return (
    <>
      <PageHeader
        eyebrow={project?.client.name}
        title="Action plan"
        actions={
          <>
            <Button>
              <Copy size={16} aria-hidden />
              Copy as brief
            </Button>
            <Button variant="primary">
              <Download size={16} aria-hidden />
              Export CSV
            </Button>
          </>
        }
      />
      {items.error || tree.error ? (
        <QueryError
          title="Couldn't load the action plan"
          error={(items.error ?? tree.error)!}
          onRetry={() => {
            void items.refetch();
            void tree.refetch();
          }}
        />
      ) : project && items.data && tree.data ? (
        <PlanView project={project} items={items.data} tree={tree.data} />
      ) : (
        <PageSkeleton label="Loading the action plan" withHeader={false} />
      )}
    </>
  );
}

interface PlanRow {
  item: PlanItem;
  type: ActionType;
  name: string;
  parent: string | undefined;
  href: string;
  /** The screen the row links to, for prefetching on hover. */
  target: { screen: 'category' } | { screen: 'subcategory'; id: number };
  /** How far the client is behind on this subcategory today, worked out from the latest data. */
  /** keywords: what the top competitor's pages rank for here; null = no competitor page. */
  opportunity: { label: string; strong: boolean; keywords: number | null };
}

function PlanView({
  project,
  items,
  tree,
}: {
  project: Project;
  items: PlanItem[];
  tree: SubcategoryNode[];
}) {
  const links = useLinks();
  const [filter, setFilter] = useUrlState<Filter>('type', 'all', filterParam);
  const update = useUpdatePlanItem(project.id);
  const remove = useRemovePlanItem(project.id);
  const prefetchProps = usePrefetchProps();
  const prefetchRow = (r: PlanRow) =>
    r.target.screen === 'category'
      ? prefetchProps('category')
      : prefetchProps('subcategory', r.target.id);

  const rows = useMemo<PlanRow[]>(() => {
    const sites = projectSites(project);
    const byId = new Map(tree.map((n) => [n.id, n]));
    return items.map((item) => {
      const node = byId.get(item.subcategory_id);
      const parent = node?.parent_id != null ? byId.get(node.parent_id) : undefined;
      const coverage = sites.map((s) => node?.coverage.find((c) => c.site_id === s.site.id));
      const traffic = coverage.map((c) => c?.traffic ?? 0);
      const cmp = compareRow(traffic);
      // The competitor with the most traffic here: what its pages rank for is the size of the prize.
      const topIndex = topCompetitor(traffic);
      const top = topIndex === null ? undefined : coverage[topIndex];
      const label =
        cmp.leader === null
          ? 'No traffic yet'
          : cmp.leader === 0
            ? `${project.client.name} leads`
            : `${formatNumber(cmp.gap ?? 0)} gap`;
      return {
        item,
        type: actionTypeOf(item),
        name: item.proposed_name ?? node?.display_name ?? `Subcategory ${item.subcategory_id}`,
        parent: parent?.display_name,
        href: node ? nodeHref(links, node) : links.subcategory(item.subcategory_id),
        target:
          node && nodeScreen(node) !== 'subcategory'
            ? { screen: 'category' as const }
            : { screen: 'subcategory' as const, id: item.subcategory_id },
        opportunity: {
          label,
          strong: (cmp.gap ?? 0) > 0,
          keywords: top ? top.ranking_keywords : null,
        },
      };
    });
  }, [items, tree, project, links]);

  const count = (pred: (r: PlanRow) => boolean) => rows.filter(pred).length;
  const visible = filter === 'all' ? rows : rows.filter((r) => r.type === filter);
  const progress = {
    done: count((r) => r.item.status === 'done'),
    prog: count((r) => r.item.status === 'in_progress'),
    todo: count((r) => r.item.status === 'todo'),
  };

  if (!rows.length) {
    return (
      <EmptyState title="Nothing in the action plan yet" aria-label="Empty action plan">
        Add content gaps from Categories or from a Subcategory page, and they appear here with their
        status and owner.
      </EmptyState>
    );
  }

  return (
    <>
      <Well aria-label="Plan summary" columns={4}>
        <StatTile size="lg" label="Actions" value={rows.length} />
        <StatTile size="lg" label="New pages" value={count((r) => r.type === 'new-page')} />
        <StatTile
          size="lg"
          label="Structure changes"
          value={count((r) => r.type === 'structure')}
        />
        <StatTile size="lg" label="Page fixes" value={count((r) => r.type === 'page-fix')} />
        <Tile className="col-span-full flex flex-col gap-3.5 px-5 py-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-small font-semibold text-ink-2">Progress</span>
            <span className="flex flex-wrap gap-2">
              <StatusChip status="done">
                <span className="tabular-nums">{progress.done}</span>
              </StatusChip>
              <StatusChip status="in-progress">
                <span className="tabular-nums">{progress.prog}</span>
              </StatusChip>
              <StatusChip status="todo">
                <span className="tabular-nums">{progress.todo}</span>
              </StatusChip>
            </span>
          </div>
          <ProgressBar
            segments={[
              { key: 'done', label: 'Done', value: progress.done, color: chartPalette.success },
              { key: 'prog', label: 'In progress', value: progress.prog, color: chartPalette.info },
              { key: 'todo', label: 'To do', value: progress.todo, color: chartPalette.track },
            ]}
          />
        </Tile>
      </Well>

      <Card aria-label="Actions">
        <CardHeader
          title="Actions"
          count={visible.length}
          actions={
            <SegmentedControl
              aria-label="Filter by action type"
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'new-page', label: 'New pages' },
                { value: 'structure', label: 'Structure' },
                { value: 'page-fix', label: 'Page fixes' },
              ]}
            />
          }
        />
        <Table minWidth={1050}>
          <colgroup>
            <col className="w-[22%]" />
            <col className="w-[15%]" />
            <col />
            <col className="w-[13%]" />
            <col className="w-[15%]" />
            <col className="w-[84px]" />
            <col className="w-[64px]" />
          </colgroup>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Category</TableHeaderCell>
              <TableHeaderCell>Action</TableHeaderCell>
              <TableHeaderCell>Recommendation</TableHeaderCell>
              <TableHeaderCell
                align="right"
                info={`Top line: the leading site's traffic minus ${project.client.name}'s today. Bottom line: keywords the top competitor's pages rank for. Worked out from the latest data, never stored.`}
              >
                Opportunity
              </TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell srOnly>Next step</TableHeaderCell>
              <TableHeaderCell srOnly>Remove</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((r) => (
              <TableRow key={r.item.id}>
                <TableCell>
                  <CellStack
                    overline={r.parent}
                    primary={
                      <Link
                        to={r.href}
                        className="block truncate font-medium text-ink"
                        title={r.name}
                      >
                        {r.name}
                      </Link>
                    }
                  />
                </TableCell>
                <TableCell>
                  <ActionTypePill type={r.type} />
                  {r.item.evidence && <SubText className="mt-1.5">{r.item.evidence}</SubText>}
                </TableCell>
                <TableCell>
                  <Truncate lines={2} className="text-small text-ink-2">
                    {r.item.recommendation}
                  </Truncate>
                </TableCell>
                <TableCell align="right">
                  <CellStack
                    primary={r.opportunity.label}
                    primaryClassName={r.opportunity.strong ? 'font-medium text-ink' : 'text-ink-4'}
                    secondary={
                      r.opportunity.keywords === null
                        ? undefined
                        : `${formatNumber(r.opportunity.keywords)} keywords`
                    }
                  />
                </TableCell>
                <TableCell>
                  <StatusChip
                    status={workStatusOf(r.item)}
                    onStatusChange={(next) =>
                      update.mutate({ item: r.item, patch: { status: apiStatus(next) } })
                    }
                  />
                  <OwnerField
                    name={r.name}
                    owner={r.item.owner}
                    onSave={(owner) => update.mutate({ item: r.item, patch: { owner } })}
                  />
                </TableCell>
                <TableCell>
                  <Button
                    asChild
                    size="sm"
                    variant={r.type === 'new-page' ? 'primary' : 'secondary'}
                  >
                    <Link to={r.href} aria-label={`Open ${r.name}`} {...prefetchRow(r)}>
                      Open
                    </Link>
                  </Button>
                </TableCell>
                <TableCell align="right">
                  <IconButton
                    aria-label={`Remove ${r.name} from the plan`}
                    onClick={() => remove.mutate(r.item)}
                  >
                    <X size={16} aria-hidden />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}

/** Who owns an action. Click to edit; Enter or leaving the field saves, Escape cancels. */
function OwnerField({
  name,
  owner,
  onSave,
}: {
  name: string;
  owner: string | null;
  onSave: (owner: string | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <button
        type="button"
        onClick={() => setDraft(owner ?? '')}
        aria-label={owner ? `Owner of ${name}: ${owner}. Change` : `Add an owner for ${name}`}
        className="mt-1.5 block max-w-full cursor-pointer truncate text-left text-caption text-muted hover:text-ink"
      >
        {owner ?? 'Add owner'}
      </button>
    );
  }

  const save = () => {
    const next = draft.trim() || null;
    setDraft(null);
    if (next !== owner) onSave(next);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') save();
    if (e.key === 'Escape') setDraft(null);
  };

  return (
    <TextField
      label={`Owner of ${name}`}
      hideLabel
      size="sm"
      autoFocus
      value={draft}
      placeholder="Owner"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={onKeyDown}
      className="mt-1.5"
    />
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Copy, Download, X } from 'lucide-react';
import {
  ActionTypePill,
  Button,
  Card,
  CardHeader,
  CellStack,
  IconButton,
  PageHeader,
  ProgressBar,
  SegmentedControl,
  SourceFooter,
  StatTile,
  StatusChip,
  SubText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tile,
  Truncate,
  Well,
  chartPalette,
  formatNumber,
  type ActionType,
  type WorkStatus,
} from '@metamenu/ui';
import { planActions } from '../mocks/plan';
import { project } from '../mocks/project';
import { useLinks } from '../app/project';

type Filter = 'all' | ActionType;

export function ActionPlanPage() {
  const links = useLinks();
  const [filter, setFilter] = useState<Filter>('all');
  const [statuses, setStatuses] = useState<Record<string, WorkStatus>>({});
  const [removed, setRemoved] = useState<string[]>([]);

  const live = useMemo(
    () =>
      planActions
        .filter((a) => !removed.includes(a.id))
        .map((a) => ({ ...a, status: statuses[a.id] ?? a.status })),
    [removed, statuses],
  );
  const count = (pred: (a: (typeof live)[number]) => boolean) => live.filter(pred).length;
  const visible = filter === 'all' ? live : live.filter((a) => a.type === filter);
  const progress = {
    done: count((a) => a.status === 'done'),
    prog: count((a) => a.status === 'in-progress'),
    todo: count((a) => a.status === 'todo'),
  };

  return (
    <>
      <PageHeader
        eyebrow={project.name}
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

      <Well aria-label="Plan summary" columns={4}>
        <StatTile size="lg" label="Actions" value={live.length} />
        <StatTile size="lg" label="New pages" value={count((a) => a.type === 'new-page')} />
        <StatTile
          size="lg"
          label="Structure changes"
          value={count((a) => a.type === 'structure')}
        />
        <StatTile size="lg" label="Page fixes" value={count((a) => a.type === 'page-fix')} />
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
            <col className="w-[13%]" />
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
                info="Top line: your traffic today minus the top competitor's. Bottom line: monthly search volume. Volume is demand, not traffic."
              >
                Opportunity
              </TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell srOnly>Next step</TableHeaderCell>
              <TableHeaderCell srOnly>Remove</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((a) => {
              const href = a.target === 'subcategory' ? links.subcategory() : links.category();
              return (
                <TableRow key={a.id}>
                  <TableCell>
                    <CellStack
                      overline={a.parent}
                      primary={
                        <Link
                          to={href}
                          className="block truncate font-medium text-ink"
                          title={a.name}
                        >
                          {a.name}
                        </Link>
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <ActionTypePill type={a.type} />
                    <SubText className="mt-1.5">{a.evidence}</SubText>
                  </TableCell>
                  <TableCell>
                    <Truncate lines={2} className="text-small text-ink-2">
                      {a.recommendation}
                    </Truncate>
                  </TableCell>
                  <TableCell align="right">
                    <CellStack
                      primary={
                        a.gap === null
                          ? a.type === 'new-page'
                            ? 'No page yet'
                            : '—'
                          : `${formatNumber(a.gap)} gap`
                      }
                      primaryClassName={a.gap === null ? 'text-ink-4' : 'font-medium text-ink'}
                      secondary={a.volume === null ? 'No search data' : `${a.volume} vol.`}
                    />
                  </TableCell>
                  <TableCell>
                    <StatusChip
                      status={a.status}
                      onStatusChange={(next) => setStatuses((s) => ({ ...s, [a.id]: next }))}
                    />
                    <SubText className="mt-1.5">{a.owner}</SubText>
                  </TableCell>
                  <TableCell>
                    <Button
                      asChild
                      size="sm"
                      variant={a.type === 'new-page' ? 'primary' : 'secondary'}
                    >
                      <Link to={href} aria-label={`Open ${a.name}`}>
                        Open
                      </Link>
                    </Button>
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      aria-label={`Remove ${a.name} from the plan`}
                      onClick={() => setRemoved((r) => [...r, a.id])}
                    >
                      <X size={16} aria-hidden />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <SourceFooter>Traffic and search volume: {project.source}</SourceFooter>
    </>
  );
}

import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  BarTrack,
  BucketCard,
  Button,
  Card,
  CellStack,
  SiteDot,
  SiteValueCell,
  Select,
  Skeleton,
  SortableHeaderCell,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  TextField,
  Well,
  cn,
  formatCompact,
  formatNumber,
  truncateMiddle,
  type RankingStatus,
} from '@metamenu/ui';
import { projectQueries } from '../../api/queries';
import type { Recommendation } from '../../api/types';
import { usePrefetchScreen } from '../../app/prefetch';
import { useLinks } from '../../app/project';
import { QueryError } from '../../components/QueryError';
import { gapNote, statusRule, type ProjectSite } from '../../domain/compare';
import { newPageRecOf, planEvidence } from '../../domain/plan';
import { NodePlanButton } from '../../components/NodePlanButton';
import {
  enumParam,
  useClearUrlState,
  useUrlState,
  useUrlText,
  type ParamCodec,
} from '../../lib/urlState';
import {
  firstGroup,
  groups,
  kindLabel,
  cellTag,
  kindsIn,
  matchesQuery,
  morePagesNote,
  parseSort,
  sortRows,
  toTableRows,
  type SortKey,
  type TableRow as PageTableRow,
} from './pageRows';

const groupParam = enumParam<RankingStatus | ''>(['', ...groups]);
const sortParam: ParamCodec<string> = {
  parse: (raw) => (parseSort(raw) ? raw : undefined),
  serialize: (v) => v,
};
const DEFAULT_SORT = 'gap:desc';
/** Rows shown at first and added by "Show more": a category's subtree can have hundreds of topics. */
const PAGE_SIZE = 50;

const pathOf = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';

function description(group: RankingStatus, client: string): string {
  switch (group) {
    case 'performing':
      return `Topics where ${client}'s page gets at least as much traffic as each competitor's equivalent page. Protect these first.`;
    case 'potential':
      return `${client} has a page with traffic, but a competitor's equivalent page earns more. The traffic gap is the difference.`;
    case 'not-ranking':
      return `${client} has a page but it earns almost no traffic. Competitor pages show what the topic is worth.`;
    case 'gap':
      return `Topics competitors cover with their own page and ${client} doesn't. The leading competitor's traffic is a benchmark for a new page.`;
  }
}

/** Gaps can be large (55.7K) or small (8,445): compact from 10K up. */
const formatGap = (v: number) => (v >= 10_000 ? formatCompact(v) : formatNumber(v));

/**
 * "Page-level performance and opportunities": one row per topic under this subcategory, each site's
 * page for it side by side, split into the four ranking groups. Loads on its own, so the rest of the
 * page doesn't wait for it.
 */
export function PageLevelCard({
  projectId,
  subcategoryId,
  subcategoryName,
  sites,
  recommendations,
}: {
  projectId: number;
  subcategoryId: number;
  subcategoryName: string;
  sites: ProjectSite[];
  recommendations: Recommendation[];
}) {
  const query = useQuery(projectQueries.pageRows(projectId, subcategoryId));
  const client = sites[0]!.site.name;
  const competitors = sites.slice(1).map((s) => s.site.name);

  return (
    <Card aria-label="Page-level performance and opportunities">
      <div className="flex flex-col gap-1 px-6 pt-[22px] pb-[18px]">
        <h2 className="m-0 text-heading font-medium tracking-heading">
          Page-level performance and opportunities
        </h2>
        <span className="text-small text-muted">
          {subcategoryName} · {client} vs {competitors.join(' and ')} · one row per category page,
          brand, size or type a site earns traffic with
        </span>
      </div>
      {query.error ? (
        <div className="px-6 pb-6">
          <QueryError
            title="Couldn't load the page-level table"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : query.data ? (
        <PageTable
          rows={query.data}
          currentId={subcategoryId}
          sites={sites}
          recommendations={recommendations}
        />
      ) : (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading the page-level table"
          className="flex flex-col gap-4 px-6 pb-6"
        >
          <Skeleton className="h-[38px] w-[560px] max-w-full rounded-md" />
          <Skeleton className="h-[320px]" />
        </div>
      )}
    </Card>
  );
}

function PageTable({
  rows: apiRows,
  currentId,
  sites,
  recommendations,
}: {
  rows: Parameters<typeof toTableRows>[0];
  currentId: number;
  sites: ProjectSite[];
  recommendations: Recommendation[];
}) {
  const links = useLinks();
  const prefetchScreen = usePrefetchScreen();
  const prefetch = (id: number) => prefetchScreen('subcategory', id);
  const all = useMemo(() => toTableRows(apiRows), [apiRows]);

  const [groupRaw, setGroup] = useUrlState('group', '', groupParam);
  const [search, setSearch] = useUrlText('q');
  const [sortRaw, setSort] = useUrlState('sort', DEFAULT_SORT, sortParam);
  const [kindRaw, setKind] = useUrlText('topic');
  // Typing stays instant; the table catches up a moment later on big lists.
  const deferredSearch = useDeferredValue(search);
  const clear = useClearUrlState();

  const group = groupRaw || firstGroup(all);
  const sort = parseSort(sortRaw)!;
  const inGroup = useMemo(() => all.filter((r) => r.row.status === group), [all, group]);
  const kinds = useMemo(() => kindsIn(inGroup), [inGroup]);
  // A topic kind this group doesn't have (picked in another tab) shows everything.
  const kind = kinds.includes(kindRaw) ? kindRaw : '';
  const matching = useMemo(
    () =>
      sortRows(
        inGroup.filter((r) => (!kind || r.kind === kind) && matchesQuery(r, deferredSearch)),
        sort.key,
        sort.dir,
      ),
    [inGroup, kind, deferredSearch, sort.key, sort.dir],
  );
  // "Show more" counts for this view only: a new tab, filter or sort starts from the first page again.
  const view = `${group}|${kind}|${deferredSearch}|${sortRaw}`;
  const [more, setMore] = useState({ view, limit: PAGE_SIZE });
  const limit = more.view === view ? more.limit : PAGE_SIZE;
  const shown = matching.slice(0, limit);
  const filtered = search.trim() !== '' || kind !== '';
  const maxGap = Math.max(1, ...shown.map((r) => r.gap ?? 0));
  const client = sites[0]!.site.name;

  const sortBy = (key: SortKey) => {
    const next =
      sort.key === key ? (sort.dir === 'asc' ? 'desc' : 'asc') : key === 'title' ? 'asc' : 'desc';
    setSort(`${key}:${next}`);
  };
  const sortOf = (key: SortKey) => (sort.key === key ? sort.dir : undefined);

  return (
    <div className="flex flex-col">
      {/* Each group doubles as the table's filter. */}
      <div className="px-6">
        <Well aria-label="Page groups" columns={4}>
          {groups.map((g) => {
            const inBucket = all.filter((r) => r.row.status === g);
            return (
              <BucketCard
                key={g}
                status={g}
                count={inBucket.length}
                traffic={formatGap(inBucket.reduce((sum, r) => sum + (r.gap ?? 0), 0))}
                trafficLabel="Traffic gap"
                info={statusRule(g, client)}
                selected={group === g}
                onSelect={() => setGroup(g)}
              />
            );
          })}
        </Well>
      </div>
      <div className="flex flex-col gap-[18px] px-6 pt-[18px] pb-[18px]">
        <p className="m-0 text-[13.5px] leading-normal text-ink-3">{description(group, client)}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <TextField
            label="Filter pages"
            hideLabel
            size="sm"
            type="search"
            placeholder="Filter by page, URL or keyword"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-[360px] flex-[1_1_240px]"
          />
          {kinds.length > 1 && (
            <Select
              label="Topic"
              hideLabel
              size="sm"
              value={kind}
              onValueChange={setKind}
              options={[
                { value: '', label: 'All topics' },
                ...kinds.map((k) => ({
                  value: k,
                  label: `${kindLabel(k)} (${inGroup.filter((r) => r.kind === k).length})`,
                })),
              ]}
            />
          )}
          {filtered && (
            <Button variant="text" onClick={() => clear(['q', 'topic'])}>
              Clear filters
            </Button>
          )}
          <span aria-live="polite" className="ml-auto text-small text-muted tabular-nums">
            Showing {shown.length} of {inGroup.length}
          </span>
        </div>
      </div>
      <div className="border-t border-line-faint">
        <Table minWidth={sites.length * 168 + 560}>
          <colgroup>
            <col />
            {sites.map((s) => (
              <col key={s.site.id} className="w-[168px]" />
            ))}
            <col className="w-[156px]" />
            <col className="w-[96px]" />
          </colgroup>
          <TableHead>
            <TableRow>
              <SortableHeaderCell sort={sortOf('title')} onSort={() => sortBy('title')}>
                {group === 'gap' ? 'Content opportunity' : 'Page'}
              </SortableHeaderCell>
              {sites.map((s) => (
                <SortableHeaderCell
                  key={s.site.id}
                  align="right"
                  sort={sortOf(`site-${s.index}`)}
                  onSort={() => sortBy(`site-${s.index}`)}
                  leading={<SiteDot color={s.color} />}
                >
                  {s.site.name}
                </SortableHeaderCell>
              ))}
              <SortableHeaderCell
                align="right"
                sort={sortOf('gap')}
                onSort={() => sortBy('gap')}
                info={`The leading site's monthly organic traffic minus ${client}'s. Zero when ${client} leads.`}
              >
                Traffic gap
              </SortableHeaderCell>
              <TableHeaderCell align="right" srOnly>
                Action plan
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r) => (
              <PageTableRowView
                key={r.key}
                r={r}
                sites={sites}
                maxGap={maxGap}
                href={r.nodeId === currentId ? null : links.subcategory(r.nodeId)}
                onPrefetch={() => prefetch(r.nodeId)}
                rec={r.row.topic === null ? newPageRecOf(recommendations, r.nodeId) : undefined}
              />
            ))}
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={sites.length + 3} className="py-8 text-center text-muted">
                  {inGroup.length ? 'No pages match these filters.' : 'Nothing in this group.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {matching.length > shown.length && (
        <div className="flex justify-center border-t border-line-faint px-6 py-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setMore({ view, limit: limit + PAGE_SIZE })}
          >
            Show {Math.min(PAGE_SIZE, matching.length - shown.length)} more
          </Button>
        </div>
      )}
      <Legend />
    </div>
  );
}

function PageTableRowView({
  r,
  sites,
  maxGap,
  href,
  onPrefetch,
  rec,
}: {
  r: PageTableRow;
  sites: ProjectSite[];
  maxGap: number;
  /** Link to the row's node's Subcategory page; null when it's this page. */
  href: string | null;
  onPrefetch: () => void;
  rec: Recommendation | undefined;
}) {
  const leader = r.leader !== null ? sites[r.leader] : undefined;
  return (
    <TableRow>
      <TableCell>
        <CellStack
          primary={
            href ? (
              <Link
                to={href}
                className="block truncate font-medium text-ink"
                title={r.title}
                onMouseEnter={onPrefetch}
                onFocus={onPrefetch}
              >
                {r.title}
              </Link>
            ) : (
              <span className="block truncate font-medium text-ink" title={r.title}>
                {r.title}
              </span>
            )
          }
          secondary={r.meta}
        />
      </TableCell>
      {r.cells.map(({ cell, state }, i) => {
        const site = sites[i]!;
        const path = cell.url ? pathOf(cell.url) : '';
        const link = cell.url
          ? {
              href: cell.url,
              text: truncateMiddle(path, 26),
              title: cell.url,
              siteName: site.site.name,
            }
          : undefined;
        const note = morePagesNote(cell, formatCompact);
        const tag = cellTag(cell);
        if (state === 'none') {
          return (
            <SiteValueCell key={site.site.id} color={site.color} value="No page" tone="empty" />
          );
        }
        if (state === 'no-data') {
          return (
            <SiteValueCell
              key={site.site.id}
              color={site.color}
              value="No data"
              tone="muted"
              sub="Not collected"
              tag={tag}
            />
          );
        }
        if (state === 'not-ranking') {
          return (
            <SiteValueCell
              key={site.site.id}
              color={site.color}
              value="Not ranking"
              tone="danger"
              link={link}
              note={note}
              tag={tag}
            />
          );
        }
        return (
          <SiteValueCell
            key={site.site.id}
            color={site.color}
            winner={r.leader === i}
            value={formatNumber(cell.traffic ?? 0)}
            link={link}
            note={note}
            tag={tag}
          />
        );
      })}
      <TableCell align="right">
        {r.gap === null ? (
          <CellStack
            primary="No data"
            primaryClassName="text-subtle"
            secondary={`${sites[0]!.site.name} data missing`}
          />
        ) : (
          <>
            <CellStack
              primary={formatNumber(r.gap)}
              primaryClassName={cn(
                'text-[14.5px] font-semibold',
                r.gap > 0 ? 'text-ink' : 'text-success-fg',
              )}
              secondary={`${gapNote(r, sites)}${r.gap > 0 && r.benchmark ? ', benchmark' : ''}`}
            />
            <BarTrack
              value={r.gap}
              max={maxGap}
              size="sm"
              align="end"
              color={leader?.color}
              className="mt-1.5"
            />
          </>
        )}
      </TableCell>
      <TableCell align="right">
        {/* Every row, as on the board: its recommendation, or an item of its own. */}
        <NodePlanButton
          node={{
            id: r.nodeId,
            name: r.title,
            clientHasPage: r.cells[0]?.cell.page_id != null,
            evidence: planEvidence(
              r,
              sites.map((s) => s.site.name),
            ),
            // A topic row's item is its own ("Pampers Disposable Diapers"), apart from the node's.
            ...(r.row.topic !== null && {
              proposedName: r.title,
              pageId: r.cells[0]?.cell.page_id ?? null,
            }),
          }}
          rec={rec}
          itemName={r.title}
        />
      </TableCell>
    </TableRow>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-[22px] gap-y-2.5 border-t border-line-faint px-6 py-3.5 text-[12.5px] text-ink-4">
      <span className="inline-flex items-center gap-2">
        <span
          aria-hidden
          className="inline-block size-3 rounded-[3px] border border-info-wash-line bg-info-wash"
        />
        Shaded and bold: most traffic in the row
      </span>
      <span className="inline-flex items-center gap-2">
        <span className="font-medium text-danger-fg">Not ranking</span>page exists, no traffic
      </span>
      <span className="inline-flex items-center gap-2">
        <span className="text-subtle italic">No page</span>no page for this topic on that site
      </span>
      <span className="inline-flex items-center gap-2">
        <span className="text-subtle">No data</span>not collected yet, left out of the gap
      </span>
      <span className="inline-flex items-center gap-2">
        <span className="rounded-sm border border-line px-1 text-[11px] leading-4 text-muted">
          Filter
        </span>
        a filtered view of a collection (brand, size…), not a page of its own
      </span>
    </div>
  );
}

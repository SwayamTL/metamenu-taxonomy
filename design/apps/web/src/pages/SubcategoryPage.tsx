import { Fragment, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Download, ExternalLink } from 'lucide-react';
import {
  Breadcrumb,
  BreadcrumbItem,
  Button,
  Callout,
  Card,
  CardHeader,
  CellStack,
  ElementStatusPill,
  IconButton,
  MatchPill,
  PageHeader,
  PageMatchPicker,
  PathCrumbs,
  PathEditor,
  Pill,
  PlanToggleButton,
  ProposalCard,
  RankingStatusPill,
  Skeleton,
  SourceFooter,
  StatTile,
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
  Tooltip,
  Truncate,
  cn,
  formatNumber,
  formatSigned,
  truncateMiddle,
  type MatchChoice,
  type MatchState,
} from '@metamenu/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { isNotFound } from '../api/client';
import { usePlanToggle } from '../api/mutations';
import { projectQueries } from '../api/queries';
import type {
  KeywordPage,
  KeywordRow,
  Project,
  Recommendation,
  SubcategoryDetail,
  SubcategoryPage as ApiPage,
} from '../api/types';
import { useLinks, useProject, useProjectId } from '../app/project';
import { ContentElementsTable } from '../components/ContentElementsTable';
import { PageSkeleton } from '../components/PageSkeleton';
import { QueryError } from '../components/QueryError';
import { enumParam, useUrlState } from '../lib/urlState';
import { contentElements, schemaTypes } from '../mocks/audit';
import { subcategoryElementNames } from '../mocks/subcategory';

const tabs = ['overview', 'keywords', 'audit'] as const;
type Tab = (typeof tabs)[number];
const tabParam = enumParam(tabs);
const brandedParam = enumParam(['hide', 'show'] as const);

/** AI matches at or above this confidence are accepted automatically; below it they need a review. */
const autoMatchThreshold = 90;
/** How many other pages of the same site to offer when changing a match. */
const maxCandidates = 8;

// ------------------------------------------------------------------ data loading

export function SubcategoryPage() {
  const { subcategoryId = '' } = useParams();
  const projectId = useProjectId();
  const project = useProject();
  const id = /^\d+$/.test(subcategoryId) ? Number(subcategoryId) : null;

  // Moving to another subcategory keeps the current one on screen (dimmed) until the new one
  // arrives, instead of flashing an empty page.
  const detail = useQuery({
    ...projectQueries.subcategory(projectId, id ?? 0),
    enabled: id !== null,
    placeholderData: keepPreviousData,
  });
  // Keywords are their own section: they load (or fail) without holding up the page.
  const keywords = useQuery({
    ...projectQueries.keywords(projectId, id ?? 0),
    enabled: id !== null,
  });
  // One project-wide list, shared with Categories.
  const recs = useQuery(projectQueries.recommendations(projectId));
  const plan = usePlanToggle(projectId);

  if (id === null || (detail.error && isNotFound(detail.error))) {
    return (
      <>
        <PageHeader size="md" title="Subcategory not found" />
        <Callout tone="warning" title="Couldn't load this subcategory">
          {`"${subcategoryId}" isn't a subcategory in this project. Pick one from the category tree.`}
        </Callout>
      </>
    );
  }
  if (detail.error) {
    return (
      <>
        <PageHeader size="md" title="Subcategory" />
        <QueryError
          title="Couldn't load this subcategory"
          error={detail.error}
          onRetry={() => void detail.refetch()}
        />
      </>
    );
  }
  if (!project || !detail.data) {
    return <PageSkeleton label="Loading the subcategory" tiles={5} />;
  }

  const switching = detail.isPlaceholderData;
  const subId = detail.data.id;
  return (
    <div
      aria-busy={switching || undefined}
      className={cn(
        'flex flex-col gap-7 transition-opacity',
        switching && 'pointer-events-none opacity-60',
      )}
    >
      <SubcategoryView
        // A new subcategory starts with fresh match decisions.
        key={subId}
        project={project}
        detail={detail.data}
        keywords={switching || keywords.isPlaceholderData ? undefined : keywords.data}
        keywordsError={keywords.error}
        onRetryKeywords={() => void keywords.refetch()}
        recommendations={(recs.data ?? []).filter((r) => r.subcategory.id === subId)}
        onPlanToggle={plan.toggle}
      />
    </div>
  );
}

// ------------------------------------------------------------------ view model

interface PageOption {
  pageId: number;
  name: string;
  url: string;
  breadcrumb: string[];
  traffic: number;
  rankingKeywords: number | null;
}

interface PageMatch {
  /** Site id as a string; "you" for the client. */
  id: string;
  siteId: number;
  site: string;
  short: string;
  you?: boolean;
  /** The suggested page: the site's highest-traffic page labelled with this subcategory. */
  page: PageOption | null;
  /** AI match confidence in %. */
  confidence?: number;
  candidates: PageOption[];
}

type Decision =
  { kind: 'confirmed' } | { kind: 'rejected' } | { kind: 'changed'; page: PageOption };

/** A short display name for a page: the last breadcrumb level, or the last part of its path. */
function pageName(p: ApiPage): string {
  const crumb = p.breadcrumb.at(-1);
  if (crumb) return crumb;
  const path = new URL(p.url).pathname.split('/').filter(Boolean);
  return path.at(-2)?.replace(/-/g, ' ') ?? p.url;
}

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');

function toOption(p: ApiPage): PageOption {
  return {
    pageId: p.page_id,
    name: pageName(p),
    url: p.url,
    breadcrumb: p.breadcrumb,
    traffic: p.traffic ?? 0,
    rankingKeywords: p.ranking_keywords,
  };
}

function buildMatches(project: Project, pages: ApiPage[]): PageMatch[] {
  // The API sorts each site's pages: primary label first, then by traffic.
  const bySite = (siteId: number) => pages.filter((p) => p.site_id === siteId);
  const yours = bySite(project.client.id);
  return [
    {
      id: 'you',
      siteId: project.client.id,
      site: `${project.client.name} (you)`,
      short: project.client.name,
      you: true,
      page: yours[0] ? toOption(yours[0]) : null,
      candidates: [],
    },
    ...project.competitors.map((c) => {
      const own = bySite(c.id);
      const first = own[0];
      return {
        id: String(c.id),
        siteId: c.id,
        site: c.name,
        short: c.name,
        page: first ? toOption(first) : null,
        confidence: first?.confidence != null ? Math.round(first.confidence * 100) : undefined,
        candidates: own.slice(1, 1 + maxCandidates).map(toOption),
      };
    }),
  ];
}

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

// ------------------------------------------------------------------ page

function SubcategoryView({
  project,
  detail,
  keywords,
  keywordsError,
  onRetryKeywords,
  recommendations,
  onPlanToggle,
}: {
  project: Project;
  detail: SubcategoryDetail;
  /** undefined while loading. */
  keywords: KeywordPage | undefined;
  keywordsError: Error | null;
  onRetryKeywords: () => void;
  recommendations: Recommendation[];
  onPlanToggle: (rec: Recommendation, add: boolean) => void;
}) {
  const links = useLinks();
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const [tab, setTab] = useUrlState<Tab>('tab', 'overview', tabParam);
  const [branded, setBranded] = useUrlState('branded', 'hide', brandedParam);
  const hideBranded = branded === 'hide';

  const matches = buildMatches(project, detail.pages);
  const you = matches[0]!;

  const setDecision = (id: string, d: Decision | null) => {
    setDecisions((all) => {
      const next = { ...all };
      if (d) next[id] = d;
      else delete next[id];
      return next;
    });
    setPicking(null);
  };

  const stateOf = (m: PageMatch): MatchState => {
    if (m.you) return 'yours';
    const d = decisions[m.id];
    if (d) return d.kind;
    return (m.confidence ?? 0) >= autoMatchThreshold ? 'auto' : 'review';
  };
  const pageOf = (m: PageMatch): PageOption | null => {
    const d = decisions[m.id];
    return d?.kind === 'changed' ? d.page : m.page;
  };

  const liveCompetitors = matches
    .filter((m) => !m.you && m.page && stateOf(m) !== 'rejected')
    .map((m) => ({ ...m, page: pageOf(m)! }))
    .sort((a, b) => b.page.traffic - a.page.traffic);
  const top = liveCompetitors[0];
  const yourTraffic = you.page?.traffic ?? 0;
  const toReview = matches.filter((m) => m.page && stateOf(m) === 'review').length;

  const positionsOf = (siteId: number | undefined) =>
    detail.positions.find((p) => p.site_id === siteId);
  const yourPos = positionsOf(project.client.id);
  const topPos = positionsOf(top?.siteId);
  const kwTotal = detail.keywords.keywords;
  const across = (ranked = 0) => `top 50 for ${ranked} of ${kwTotal} keywords`;
  const avg = (v: number | null | undefined) => (v == null ? 'Not ranking' : v.toFixed(1));

  const kpis = [
    {
      label: 'Your traffic',
      value: formatNumber(yourTraffic),
      sub: you.page ? 'visits a month' : 'no page yet',
      info: `Monthly organic visits to your ${detail.display_name} page (DataForSEO estimate)`,
    },
    {
      label: `${top?.short ?? 'Competitor'} traffic`,
      value: formatNumber(top?.page.traffic ?? 0),
      sub: 'visits a month',
      info: 'Monthly organic visits to the strongest matched competitor page',
    },
    {
      label: 'Traffic gap',
      value: formatSigned(yourTraffic - (top?.page.traffic ?? 0)),
      sub: `vs ${top?.short ?? 'competitor'}`,
      info: 'Your traffic minus the top competitor page',
    },
    {
      label: 'Your avg. position',
      value: avg(yourPos?.avg_position),
      sub: across(yourPos?.keywords_ranked),
      info: 'Your average Google position over this subcategory’s keywords, counting only the ones where you are in the top 50. It is the best-ranking URL on your site, which may not be the category page.',
    },
    {
      label: `${top?.short ?? 'Competitor'} avg. position`,
      value: avg(topPos?.avg_position),
      sub: across(topPos?.keywords_ranked),
      info: 'The top competitor’s average Google position over the same keywords (its best-ranking URL)',
    },
  ];

  const applyChoice = (m: PageMatch, choice: MatchChoice) => {
    if (choice.kind === 'url') {
      setDecision(m.id, {
        kind: 'changed',
        page: {
          pageId: 0,
          name: 'Pasted page',
          url: choice.url,
          breadcrumb: [],
          traffic: 0,
          rankingKeywords: null,
        },
      });
    } else {
      setDecision(m.id, { kind: 'changed', page: m.candidates[Number(choice.id)]! });
    }
  };

  // What the action plan can take from this subcategory today.
  const headRec = recommendations.find((r) => r.rec_type === 'content_gap');
  const structureRec = recommendations.find((r) => r.rec_type === 'structure');
  const proposals = recommendations.filter((r) => r.rec_type === 'proposed_subcategory');

  // Category structure: your page and every live competitor match, by breadcrumb depth.
  const paths = [
    ...(you.page ? [{ name: project.client.name, parts: you.page.breadcrumb, you: true }] : []),
    ...liveCompetitors.map((m) => ({ name: m.short, parts: m.page.breadcrumb, you: false })),
  ];
  const competitorDepths = paths.filter((p) => !p.you && p.parts.length).map((p) => p.parts.length);
  const shallowest = competitorDepths.length ? Math.min(...competitorDepths) : null;
  const yourDepth = you.page?.breadcrumb.length || null;
  const deeper = yourDepth && shallowest ? yourDepth - shallowest : null;

  const visibleKeywords = keywords?.items.filter((k) => !(hideBranded && k.brand)) ?? [];
  const asOf = keywords?.items[0]?.as_of;

  return (
    <>
      <PageHeader
        size="md"
        eyebrow={
          detail.parent && (
            <Breadcrumb>
              <BreadcrumbItem asChild>
                <Link to={links.category()}>
                  {detail.parent.display_name ?? detail.parent.name}
                </Link>
              </BreadcrumbItem>
            </Breadcrumb>
          )
        }
        title={detail.display_name}
        badge={detail.status && <RankingStatusPill status={detail.status} size="lg" />}
        actions={
          <>
            <Button>
              <Download size={16} aria-hidden />
              Export
            </Button>
            {headRec && (
              <PlanToggleButton
                size="md"
                variant="primary"
                withIcon
                added={headRec.in_plan}
                onToggle={(add) => onPlanToggle(headRec, add)}
                addLabel="Add to action plan"
                addedLabel="In action plan"
              />
            )}
          </>
        }
      />

      {headRec && (
        <Callout tone="brand" title={headRec.title}>
          {headRec.evidence}
        </Callout>
      )}

      <section
        aria-label="Subcategory metrics"
        className="grid grid-cols-5 gap-3 max-lg:grid-cols-2"
      >
        {kpis.map((k) => (
          <StatTile key={k.label} size="sm" {...k} />
        ))}
      </section>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex flex-col gap-7">
        <TabsList aria-label="Subcategory sections">
          <TabsTrigger value="overview">Overview and structure</TabsTrigger>
          <TabsTrigger value="keywords">Keywords</TabsTrigger>
          <TabsTrigger value="audit">Page audit and schema</TabsTrigger>
        </TabsList>

        {/* ---------------------------------------------------------- Overview */}
        <TabsContent value="overview">
          <Card aria-label="Page match">
            <CardHeader
              size="md"
              className="pt-[22px] pb-4"
              title="Your page vs. competitor pages"
              description="We matched the closest page on each competitor's site. Confirm or change a match and the numbers above update."
              actions={
                <Pill tone={toReview ? 'warning' : 'success'}>
                  {toReview
                    ? `${toReview} ${toReview === 1 ? 'match' : 'matches'} to review`
                    : 'All matches checked'}
                </Pill>
              }
            />
            <Table minWidth={990}>
              <colgroup>
                <col className="w-[38%]" />
                <col className="w-[130px]" />
                <col />
                <col />
                <col className="w-[300px]" />
              </colgroup>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Page</TableHeaderCell>
                  <TableHeaderCell>Match</TableHeaderCell>
                  <TableHeaderCell align="right">Traffic a month</TableHeaderCell>
                  <TableHeaderCell
                    align="right"
                    info="Keywords the page ranks for on Google (any position, DataForSEO)"
                  >
                    Ranking keywords
                  </TableHeaderCell>
                  <TableHeaderCell align="right" srOnly>
                    Review
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {matches.map((m) => {
                  const page = pageOf(m);
                  if (!page) {
                    return (
                      <TableRow key={m.id} tone={m.you ? 'you' : 'dim'}>
                        <TableCell>
                          <CellStack
                            primary={m.site}
                            primaryClassName={cn(
                              'text-ink',
                              m.you ? 'font-semibold' : 'font-medium',
                            )}
                            secondary={
                              m.you
                                ? 'No page for this subcategory yet'
                                : 'No page labelled with this subcategory'
                            }
                          />
                        </TableCell>
                        <TableCell>
                          {m.you ? <Pill tone="info">Content gap</Pill> : <Pill>No page</Pill>}
                        </TableCell>
                        <TableCell align="right">–</TableCell>
                        <TableCell align="right">–</TableCell>
                        <TableCell />
                      </TableRow>
                    );
                  }
                  const state = stateOf(m);
                  const isPicking = picking === m.id;
                  const url = shortUrl(page.url);
                  const changed = decisions[m.id]?.kind === 'changed';
                  return (
                    <Fragment key={m.id}>
                      <TableRow
                        tone={
                          state === 'yours'
                            ? 'you'
                            : state === 'review'
                              ? 'review'
                              : state === 'rejected'
                                ? 'dim'
                                : 'default'
                        }
                      >
                        <TableCell>
                          <CellStack
                            primary={changed ? `${m.site}: ${page.name}` : m.site}
                            primaryClassName={cn(
                              'text-ink',
                              m.you ? 'font-semibold' : 'font-medium',
                            )}
                            secondary={
                              <span className="flex min-w-0 items-center gap-1">
                                <span className="truncate font-mono" title={url}>
                                  {truncateMiddle(url, 52)}
                                </span>
                                <IconButton
                                  asChild
                                  size="xs"
                                  aria-label={`Open the ${m.short} page in a new tab`}
                                >
                                  <a href={page.url} target="_blank" rel="noreferrer">
                                    <ExternalLink size={12} aria-hidden />
                                  </a>
                                </IconButton>
                              </span>
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <MatchPill state={state} confidence={m.confidence} />
                        </TableCell>
                        <TableCell
                          align="right"
                          strikeWhenDim
                          className={cn(m.you && 'font-semibold')}
                        >
                          {formatNumber(page.traffic)}
                        </TableCell>
                        <TableCell
                          align="right"
                          strikeWhenDim
                          className={cn(m.you && 'font-semibold')}
                        >
                          {page.rankingKeywords == null ? '–' : formatNumber(page.rankingKeywords)}
                        </TableCell>
                        <TableCell align="right">
                          {!m.you && !isPicking && (
                            <span className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                              {state === 'review' ? (
                                <>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setDecision(m.id, { kind: 'confirmed' })}
                                  >
                                    Confirm
                                  </Button>
                                  <Button size="sm" onClick={() => setPicking(m.id)}>
                                    Change
                                  </Button>
                                  <Button
                                    variant="text"
                                    onClick={() => setDecision(m.id, { kind: 'rejected' })}
                                  >
                                    Not a match
                                  </Button>
                                </>
                              ) : state === 'auto' ? (
                                <Button variant="text" onClick={() => setPicking(m.id)}>
                                  Change
                                </Button>
                              ) : (
                                <Button variant="text" onClick={() => setDecision(m.id, null)}>
                                  Undo
                                </Button>
                              )}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                      {isPicking && (
                        <TableRow tone="detail">
                          <TableCell colSpan={5}>
                            <PageMatchPicker
                              title={`Choose the right ${m.short} page`}
                              candidates={m.candidates.map((c, i) => ({
                                id: String(i),
                                name: c.name,
                                url: shortUrl(c.url),
                                meta: `${formatNumber(c.traffic)} visits a month · ${formatNumber(c.rankingKeywords ?? 0)} ranking keywords`,
                              }))}
                              onUse={(choice) => applyChoice(m, choice)}
                              onCancel={() => setPicking(null)}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <Card aria-label="Category structure" padding="md" className="flex flex-col gap-[18px]">
            <CardHeader
              inset={false}
              size="md"
              title="Category structure"
              addon={
                deeper != null &&
                (deeper > 0 ? (
                  <Pill tone="warning">
                    {deeper} {deeper === 1 ? 'level' : 'levels'} deeper
                  </Pill>
                ) : (
                  <Pill tone="success">Not deeper than competitors</Pill>
                ))
              }
              actions={
                <Button asChild variant="text">
                  <Link to={links.audit()}>View crawled pages</Link>
                </Button>
              }
            />
            {paths.length ? (
              <div className="flex flex-col">
                {paths.map((s) => (
                  <div
                    key={s.name}
                    className="grid grid-cols-[110px_minmax(0,1fr)_72px] items-center gap-4 border-t border-line-faint py-2.5"
                  >
                    <Truncate
                      className={cn('text-small', s.you ? 'font-semibold text-ink' : 'text-ink-3')}
                    >
                      {s.name}
                    </Truncate>
                    {s.parts.length ? (
                      <PathCrumbs parts={s.parts} nowrap />
                    ) : (
                      <span className="text-small text-muted">No breadcrumb on this page</span>
                    )}
                    <span
                      className={cn(
                        'text-right text-small whitespace-nowrap tabular-nums',
                        s.you ? 'font-semibold' : 'text-ink-4',
                        s.you && deeper ? 'text-warning-fg' : s.you && 'text-ink',
                      )}
                    >
                      {s.parts.length ? `${s.parts.length} levels` : '–'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-small text-muted">No pages to compare yet.</span>
            )}
            {deeper != null && deeper > 0 && (
              <Callout tone="neutral" title="Finding">
                Your page is {yourDepth} levels deep. The shallowest competitor page is {shallowest}{' '}
                levels deep.
              </Callout>
            )}
            {structureRec ? (
              <BreadcrumbRecommendation
                description={structureRec.title}
                path={[
                  project.client.name,
                  ...(
                    (structureRec.details.competitor_breadcrumb as string[] | undefined) ?? []
                  ).slice(1),
                ]}
                accepted={structureRec.in_plan}
                onAccept={(add) => onPlanToggle(structureRec, add)}
              />
            ) : (
              <Callout tone="neutral" title="No breadcrumb recommendation yet">
                Structure suggestions switch on once AI page-type labels (brand and hub pages) are
                loaded.
              </Callout>
            )}
          </Card>

          <section aria-label="Proposed related subcategories" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <h2 className="m-0 text-heading font-medium tracking-heading">
                  Proposed related subcategories
                </h2>
                <span className="text-body text-muted tabular-nums">{proposals.length}</span>
              </div>
              <span className="text-small text-muted">
                Competitors rank with a dedicated page. You don't have one.
              </span>
            </div>
            {proposals.length ? (
              <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
                {proposals.map((p) => (
                  <ProposalCard
                    key={p.id}
                    name={p.proposed_name ?? p.title}
                    url=""
                    need={p.evidence ?? ''}
                    volume={formatNumber(p.score ?? 0)}
                    competitors=""
                    action={
                      <PlanToggleButton
                        added={p.in_plan}
                        itemName={p.proposed_name ?? p.title}
                        onToggle={(add) => onPlanToggle(p, add)}
                      />
                    }
                  />
                ))}
              </div>
            ) : (
              <Callout tone="neutral" title="No proposals yet">
                Proposed subcategories will come from the AI verdict system, which isn't built yet.
              </Callout>
            )}
          </section>
        </TabsContent>

        {/* ---------------------------------------------------------- Keywords */}
        <TabsContent value="keywords">
          {keywordsError ? (
            <QueryError
              title="Couldn't load the keywords"
              error={keywordsError}
              onRetry={onRetryKeywords}
            />
          ) : keywords ? (
            <KeywordsCard
              project={project}
              rows={visibleKeywords}
              total={keywords.total}
              hideBranded={hideBranded}
              onHideBrandedChange={(hide) => setBranded(hide ? 'hide' : 'show')}
            />
          ) : (
            <div role="status" aria-busy="true" aria-label="Loading the keywords">
              <Skeleton className="h-[480px] rounded-2xl" />
            </div>
          )}
        </TabsContent>

        {/* ------------------------------------------------------------- Audit */}
        <TabsContent value="audit">
          <Callout tone="warning" title="Sample data">
            The page audit crawl isn't loaded yet. These rows show what the audit will look like.
          </Callout>
          <Card aria-label="Content elements">
            <CardHeader
              title="Content elements"
              actions={
                <Button asChild variant="text">
                  <Link to={links.audit()}>Open full page audit</Link>
                </Button>
              }
            />
            <ContentElementsTable
              elements={contentElements.filter((e) => subcategoryElementNames.includes(e.name))}
            />
          </Card>
          <Card aria-label="Schema markup">
            <CardHeader
              title="Schema markup"
              actions={
                <span className="text-small text-muted">1 of 4 recommended types present</span>
              }
            />
            <Table minWidth={1020}>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Type</TableHeaderCell>
                  <TableHeaderCell>What it does</TableHeaderCell>
                  <TableHeaderCell>Priority</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {schemaTypes.map((s) => (
                  <TableRow key={s.name}>
                    <TableCell className="font-mono text-small text-ink">{s.name}</TableCell>
                    <TableCell>
                      <Truncate className="text-ink-3">{s.purpose}</Truncate>
                    </TableCell>
                    <TableCell>
                      <Pill>{s.priority}</Pill>
                    </TableCell>
                    <TableCell>
                      <ElementStatusPill status={s.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      <SourceFooter>
        Traffic, search volume and rankings: DataForSEO
        {asOf ? `, keywords checked ${formatDate(asOf)}` : ''}
      </SourceFooter>
    </>
  );
}

// ------------------------------------------------------------------ keywords

/** How the client compares with the best competitor on one keyword. */
function comparison(
  k: KeywordRow,
  clientId: number,
): { tone: 'warning' | 'neutral' | 'success'; label: string } {
  const yours = k.positions.find((p) => p.site_id === clientId)?.position;
  const best = Math.min(
    ...k.positions.filter((p) => p.site_id !== clientId).map((p) => p.position),
  );
  if (k.is_gap) return { tone: 'warning', label: 'Only competitors rank' };
  if (yours == null) return { tone: 'neutral', label: 'Nobody ranks' };
  if (!Number.isFinite(best) || yours <= best) return { tone: 'success', label: 'Ahead' };
  return { tone: 'neutral', label: `Behind by ${yours - best}` };
}

function KeywordsCard({
  project,
  rows,
  total,
  hideBranded,
  onHideBrandedChange,
}: {
  project: Project;
  rows: KeywordRow[];
  total: number;
  hideBranded: boolean;
  onHideBrandedChange: (v: boolean) => void;
}) {
  const sites = [project.client, ...project.competitors];
  const position = (k: KeywordRow, siteId: number) => {
    const p = k.positions.find((x) => x.site_id === siteId);
    return p ? String(p.position) : '50+';
  };
  // The URL shown under a keyword: where you rank, or else the best-ranked competitor.
  const rankingUrl = (k: KeywordRow) =>
    (k.positions.find((p) => p.site_id === project.client.id) ?? k.positions[0])?.display_url ??
    null;

  return (
    <Card aria-label="Keywords">
      <CardHeader
        title="Keywords"
        count={total}
        actions={
          <Switch
            label="Exclude branded"
            checked={hideBranded}
            onCheckedChange={onHideBrandedChange}
          />
        }
      />
      <Table minWidth={1024}>
        <colgroup>
          <col className="w-[30%]" />
          <col />
          {sites.map((s) => (
            <col key={s.id} className="w-[84px]" />
          ))}
          <col />
          <col className="w-[18%]" />
        </colgroup>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Keyword and ranking URL</TableHeaderCell>
            <TableHeaderCell align="right">Search vol.</TableHeaderCell>
            {sites.map((s) => (
              <TableHeaderCell key={s.id} align="right">
                {s.id === project.client.id ? 'You' : s.name}
              </TableHeaderCell>
            ))}
            <TableHeaderCell>SERP feature</TableHeaderCell>
            <TableHeaderCell info="Your Google position compared with the best competitor's (top 50 only)">
              Versus competitors
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((k) => {
            const url = rankingUrl(k);
            const cmp = comparison(k, project.client.id);
            const aiOverview = k.serp_features.includes('ai_overview');
            return (
              <TableRow key={k.keyword_id}>
                <TableCell>
                  <span className="flex min-w-0 items-center gap-2">
                    <Truncate>{k.keyword}</Truncate>
                    {k.brand && <Pill size="sm">{k.brand}</Pill>}
                  </span>
                  {url && (
                    <Tooltip content={url} align="start" maxWidth={320}>
                      <span
                        tabIndex={0}
                        className="mt-1 block truncate font-mono text-caption text-muted"
                      >
                        {truncateMiddle(shortUrl(url), 36)}
                      </span>
                    </Tooltip>
                  )}
                </TableCell>
                <TableCell align="right">
                  {k.search_volume == null ? '–' : formatNumber(k.search_volume)}
                </TableCell>
                {sites.map((s) => (
                  <TableCell
                    key={s.id}
                    align="right"
                    className={s.id === project.client.id ? 'font-semibold' : 'text-ink-4'}
                  >
                    {position(k, s.id)}
                  </TableCell>
                ))}
                <TableCell>
                  <Tooltip
                    content={k.serp_features.join(', ') || 'Organic results only'}
                    maxWidth={320}
                  >
                    <span tabIndex={0}>
                      <Pill tone={aiOverview ? 'info' : 'neutral'}>
                        {aiOverview ? 'AI Overview' : 'Organic'}
                      </Pill>
                    </span>
                  </Tooltip>
                </TableCell>
                <TableCell>
                  <Pill tone={cmp.tone}>{cmp.label}</Pill>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

// ------------------------------------------------------------------ breadcrumb

type CrumbState =
  | { status: 'open' }
  | { status: 'suggested'; path: string[] }
  | { status: 'editing'; draft: string[] };

/**
 * Recommended breadcrumb from a structure recommendation. Accepting adds it to the action plan.
 * A suggested alternative stays in the browser: there is no endpoint for human suggestions yet.
 */
function BreadcrumbRecommendation({
  description,
  path,
  accepted,
  onAccept,
}: {
  description: string;
  path: string[];
  accepted: boolean;
  onAccept: (add: boolean) => void;
}) {
  const [state, setState] = useState<CrumbState>({ status: 'open' });

  if (state.status === 'editing') {
    return (
      <Callout
        tone="brand"
        title="Suggest a different breadcrumb"
        actions={
          <>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                setState({
                  status: 'suggested',
                  path: state.draft.map((x) => x.trim()).filter(Boolean),
                })
              }
            >
              Save suggestion
            </Button>
            <Button size="sm" onClick={() => setState({ status: 'open' })}>
              Cancel
            </Button>
          </>
        }
      >
        <span>Edit, add or remove levels. The last level is this page.</span>
        <PathEditor
          value={state.draft}
          onChange={(draft) => setState({ status: 'editing', draft })}
        />
        <span className="text-label text-muted">
          Your suggestion goes to the Metamenu team for review before it reaches the action plan.
        </span>
      </Callout>
    );
  }

  if (state.status === 'suggested') {
    return (
      <Callout
        tone="brand"
        title="Your suggested breadcrumb"
        addon={<Pill tone="info">Suggested by you</Pill>}
        actions={
          <>
            <Button
              size="sm"
              onClick={() => setState({ status: 'editing', draft: [...state.path] })}
            >
              Edit suggestion
            </Button>
            <Button variant="text" onClick={() => setState({ status: 'open' })}>
              Undo
            </Button>
          </>
        }
      >
        <span>
          Sent to the Metamenu team for review. It replaces our recommendation once confirmed.
        </span>
        <PathCrumbs variant="onTint" parts={state.path} />
      </Callout>
    );
  }

  if (accepted) {
    return (
      <Callout
        tone="brand"
        title="Recommended breadcrumb"
        addon={<Pill tone="success">Accepted</Pill>}
        actions={
          <Button variant="text" onClick={() => onAccept(false)}>
            Undo
          </Button>
        }
      >
        <span>
          Accepted. This move is now in your action plan, with a redirect from the old URL.
        </span>
        <PathCrumbs variant="onTint" parts={path} />
      </Callout>
    );
  }

  return (
    <Callout
      tone="brand"
      title="Recommended breadcrumb"
      actions={
        <>
          <Button variant="primary" size="sm" onClick={() => onAccept(true)}>
            Accept recommendation
          </Button>
          <Button size="sm" onClick={() => setState({ status: 'editing', draft: [...path] })}>
            Suggest a different breadcrumb
          </Button>
        </>
      }
    >
      <span>{description}</span>
      <PathCrumbs variant="onTint" parts={path} />
    </Callout>
  );
}

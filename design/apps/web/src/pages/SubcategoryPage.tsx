import { Fragment, useState } from 'react';
import { Link } from 'react-router';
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
import { ContentElementsTable } from '../components/ContentElementsTable';
import { contentElements, schemaTypes } from '../mocks/audit';
import { project, routes } from '../mocks/project';
import {
  autoMatchThreshold,
  keywords,
  pageMatches,
  proposals,
  recommendedPath,
  sitePaths,
  subcategoryElementNames,
  type PageMatch,
} from '../mocks/subcategory';

type Decision =
  | { kind: 'confirmed' }
  | { kind: 'rejected' }
  | { kind: 'changed'; name: string; path: string; traffic: number; position: number };

type BreadcrumbState =
  | { status: 'open' }
  | { status: 'accepted' }
  | { status: 'suggested'; path: string[] }
  | { status: 'editing'; draft: string[]; previous: BreadcrumbState };

export function SubcategoryPage() {
  const [plan, setPlan] = useState<string[]>(['head', '36 inch French door refrigerators']);
  const togglePlan = (key: string, add: boolean) =>
    setPlan((p) => (add ? [...p, key] : p.filter((k) => k !== key)));

  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const [crumb, setCrumb] = useState<BreadcrumbState>({ status: 'open' });
  const [hideBranded, setHideBranded] = useState(true);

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
  const effective = (m: PageMatch) => {
    const d = decisions[m.id];
    return d?.kind === 'changed' ? { ...m, ...d, site: `${m.site}: ${d.name}` } : m;
  };

  const you = pageMatches[0]!;
  const liveCompetitors = pageMatches
    .filter((m) => !m.you && stateOf(m) !== 'rejected')
    .map(effective)
    .sort((a, b) => b.traffic - a.traffic);
  const top = liveCompetitors[0];
  const gap = you.traffic - (top?.traffic ?? 0);
  const toReview = pageMatches.filter((m) => stateOf(m) === 'review').length;

  const applyChoice = (m: PageMatch, choice: MatchChoice) => {
    if (choice.kind === 'url') {
      const path = choice.url.replace(/^https?:\/\/[^/]+/, '') || choice.url;
      setDecision(m.id, { kind: 'changed', name: 'Pasted page', path, traffic: 0, position: 0 });
    } else {
      const c = m.candidates[Number(choice.id)]!;
      setDecision(m.id, { kind: 'changed', name: c.name, path: c.path, traffic: c.traffic, position: c.position });
    }
  };

  const kpis = [
    { label: 'Your traffic', value: formatNumber(you.traffic), sub: 'visits a month', info: 'Monthly organic visits to your French door page' },
    { label: `${top?.short ?? 'Competitor'} traffic`, value: formatNumber(top?.traffic ?? 0), sub: 'visits a month', info: 'Monthly organic visits to the strongest matched competitor page' },
    { label: 'Traffic gap', value: formatSigned(gap), sub: `vs ${top?.short ?? 'competitor'}`, info: 'Your traffic minus the top competitor page' },
    { label: 'Your avg. position', value: you.position.toFixed(1), sub: 'across 86 keywords', info: 'Your average Google position across this subcategory’s keywords' },
    { label: `${top?.short ?? 'Competitor'} avg. position`, value: (top?.position ?? 0).toFixed(1), sub: 'across 86 keywords', info: 'The top competitor’s average Google position for the same keywords' },
  ];

  const visibleKeywords = keywords.filter((k) => !(hideBranded && k.branded));
  const position = (v: number | null) => (v === null ? '50+' : String(v));

  return (
    <>
      <PageHeader
        size="md"
        eyebrow={
          <Breadcrumb>
            <BreadcrumbItem>Appliances</BreadcrumbItem>
            <BreadcrumbItem asChild>
              <Link to={routes.category()}>Refrigerators</Link>
            </BreadcrumbItem>
          </Breadcrumb>
        }
        title="French door refrigerators"
        badge={<RankingStatusPill status="potential" size="lg" />}
        actions={
          <>
            <Button>
              <Download size={16} aria-hidden />
              Export
            </Button>
            <PlanToggleButton
              size="md"
              variant="primary"
              withIcon
              added={plan.includes('head')}
              onToggle={(add) => togglePlan('head', add)}
              addLabel="Add to action plan"
              addedLabel="In action plan"
            />
          </>
        }
      />

      <section aria-label="Subcategory metrics" className="grid grid-cols-5 gap-3 max-lg:grid-cols-2">
        {kpis.map((k) => (
          <StatTile key={k.label} size="sm" {...k} />
        ))}
      </section>

      <Tabs defaultValue="overview" className="flex flex-col gap-7">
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
              className="pb-4 pt-[22px]"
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
                  <TableHeaderCell align="right">Avg. position</TableHeaderCell>
                  <TableHeaderCell align="right" srOnly>
                    Review
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageMatches.map((m) => {
                  const state = stateOf(m);
                  const e = effective(m);
                  const url = `${m.host}${e.path}`;
                  const isPicking = picking === m.id;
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
                            primary={e.site}
                            primaryClassName={cn('text-ink', m.you ? 'font-semibold' : 'font-medium')}
                            secondary={
                              <span className="flex min-w-0 items-center gap-1">
                                <span className="truncate font-mono" title={url}>
                                  {truncateMiddle(url, 52)}
                                </span>
                                <IconButton
                                  asChild
                                  size="xs"
                                  aria-label={`Open the ${m.site} page in a new tab`}
                                >
                                  <a href={`https://www.${url}`} target="_blank" rel="noreferrer">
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
                        <TableCell align="right" strikeWhenDim className={cn(m.you && 'font-semibold')}>
                          {formatNumber(e.traffic)}
                        </TableCell>
                        <TableCell align="right" strikeWhenDim className={cn(m.you && 'font-semibold')}>
                          {e.position.toFixed(1)}
                        </TableCell>
                        <TableCell align="right">
                          {!m.you && !isPicking && (
                            <span className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                              {state === 'review' ? (
                                <>
                                  <Button variant="primary" size="sm" onClick={() => setDecision(m.id, { kind: 'confirmed' })}>
                                    Confirm
                                  </Button>
                                  <Button size="sm" onClick={() => setPicking(m.id)}>
                                    Change
                                  </Button>
                                  <Button variant="text" onClick={() => setDecision(m.id, { kind: 'rejected' })}>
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
                                url: `${m.host}${c.path}`,
                                meta: `${formatNumber(c.traffic)} visits a month · avg. position ${c.position.toFixed(1)}`,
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
              addon={<Pill tone="warning">2 levels deeper</Pill>}
              actions={
                <span className="inline-flex items-center gap-4 text-caption text-muted">
                  Crawled 12 Nov 2026
                  <Button asChild variant="text">
                    <Link to={routes.audit()}>View crawled pages</Link>
                  </Button>
                </span>
              }
            />
            <div className="flex flex-col">
              {sitePaths.map((s) => (
                <div
                  key={s.name}
                  className="grid grid-cols-[110px_minmax(0,1fr)_72px] items-center gap-4 border-t border-line-faint py-2.5"
                >
                  <Truncate className={cn('text-small', s.you ? 'font-semibold text-ink' : 'text-ink-3')}>
                    {s.name}
                  </Truncate>
                  <PathCrumbs parts={s.parts} nowrap />
                  <span
                    className={cn(
                      'whitespace-nowrap text-right text-small tabular-nums',
                      s.you ? 'font-semibold text-warning-fg' : 'text-ink-4',
                    )}
                  >
                    {s.parts.length} levels
                  </span>
                </div>
              ))}
            </div>
            <Callout tone="neutral" title="Finding">
              Your page sits under Refrigeration and Full size. All three competitors place it directly
              under Refrigerators.
            </Callout>
            <BreadcrumbRecommendation state={crumb} onChange={setCrumb} />
          </Card>

          <section aria-label="Proposed related subcategories" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <h2 className="m-0 text-heading font-medium tracking-heading">Proposed related subcategories</h2>
                <span className="text-body tabular-nums text-muted">{proposals.length}</span>
              </div>
              <span className="text-small text-muted">Competitors rank with a dedicated page. You don't have one.</span>
            </div>
            <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
              {proposals.map((p) => (
                <ProposalCard
                  key={p.name}
                  name={p.name}
                  url={p.url}
                  need={p.need}
                  volume={formatNumber(p.volume)}
                  competitors={p.competitors}
                  action={
                    <PlanToggleButton
                      added={plan.includes(p.name)}
                      itemName={p.name}
                      onToggle={(add) => togglePlan(p.name, add)}
                    />
                  }
                />
              ))}
            </div>
          </section>
        </TabsContent>

        {/* ---------------------------------------------------------- Keywords */}
        <TabsContent value="keywords">
          <Card aria-label="Keywords">
            <CardHeader
              title="Keywords"
              count={86}
              actions={<Switch label="Exclude branded" checked={hideBranded} onCheckedChange={setHideBranded} />}
            />
            <Table minWidth={1024}>
              <colgroup>
                <col className="w-[30%]" />
                <col />
                <col className="w-[64px]" />
                <col />
                <col className="w-[72px]" />
                <col className="w-[64px]" />
                <col />
                <col className="w-[18%]" />
              </colgroup>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Keyword and ranking URL</TableHeaderCell>
                  <TableHeaderCell align="right">Search vol.</TableHeaderCell>
                  <TableHeaderCell align="right">You</TableHeaderCell>
                  <TableHeaderCell align="right">Home Depot</TableHeaderCell>
                  <TableHeaderCell align="right">Lowe's</TableHeaderCell>
                  <TableHeaderCell align="right">Abt</TableHeaderCell>
                  <TableHeaderCell>SERP feature</TableHeaderCell>
                  <TableHeaderCell info="The main reason a competitor outranks you for this keyword">
                    Why you're behind
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visibleKeywords.map((k) => (
                  <TableRow key={k.keyword}>
                    <TableCell>
                      <span className="flex min-w-0 items-center gap-2">
                        <Truncate>{k.keyword}</Truncate>
                        {k.primary && <Pill size="sm">Primary</Pill>}
                      </span>
                      <Tooltip content={k.url} align="start" maxWidth={320}>
                        <span tabIndex={0} className="mt-1 block truncate font-mono text-caption text-muted">
                          {truncateMiddle(k.url, 36)}
                        </span>
                      </Tooltip>
                    </TableCell>
                    <TableCell align="right">{formatNumber(k.volume)}</TableCell>
                    <TableCell align="right" className="font-semibold">
                      {position(k.you)}
                    </TableCell>
                    <TableCell align="right" className="text-ink-4">
                      {position(k.hd)}
                    </TableCell>
                    <TableCell align="right" className="text-ink-4">
                      {position(k.lowes)}
                    </TableCell>
                    <TableCell align="right" className="text-ink-4">
                      {position(k.abt)}
                    </TableCell>
                    <TableCell>
                      <Pill tone={k.serp === 'AI Overview' ? 'info' : 'neutral'}>{k.serp}</Pill>
                    </TableCell>
                    <TableCell>
                      <Pill tone="warning">{k.why}</Pill>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------- Audit */}
        <TabsContent value="audit">
          <Card aria-label="Content elements">
            <CardHeader
              title="Content elements"
              actions={
                <Button asChild variant="text">
                  <Link to={routes.audit()}>Open full page audit</Link>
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
              actions={<span className="text-small text-muted">1 of 4 recommended types present</span>}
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

      <SourceFooter>Traffic, search volume and rankings: {project.source}</SourceFooter>
    </>
  );
}

/** Recommended breadcrumb: accept it, or suggest and edit a different path. */
function BreadcrumbRecommendation({
  state,
  onChange,
}: {
  state: BreadcrumbState;
  onChange: (next: BreadcrumbState) => void;
}) {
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
              onClick={() => {
                const path = state.draft.map((x) => x.trim()).filter(Boolean);
                onChange({ status: 'suggested', path });
              }}
            >
              Save suggestion
            </Button>
            <Button size="sm" onClick={() => onChange(state.previous)}>
              Cancel
            </Button>
          </>
        }
      >
        <span>Edit, add or remove levels. The last level is this page.</span>
        <PathEditor value={state.draft} onChange={(draft) => onChange({ ...state, draft })} />
        <span className="text-label text-muted">
          Your suggestion goes to the Metamenu team for review before it reaches the action plan.
        </span>
      </Callout>
    );
  }

  if (state.status === 'accepted') {
    return (
      <Callout
        tone="brand"
        title="Recommended breadcrumb"
        addon={<Pill tone="success">Accepted</Pill>}
        actions={
          <Button variant="text" onClick={() => onChange({ status: 'open' })}>
            Undo
          </Button>
        }
      >
        <span>Accepted. This move is now in your action plan, with a redirect from the old URL.</span>
        <PathCrumbs variant="onTint" parts={recommendedPath} />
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
              onClick={() => onChange({ status: 'editing', draft: [...state.path], previous: state })}
            >
              Edit suggestion
            </Button>
            <Button variant="text" onClick={() => onChange({ status: 'open' })}>
              Undo
            </Button>
          </>
        }
      >
        <span>Sent to the Metamenu team for review. It replaces our recommendation once confirmed.</span>
        <PathCrumbs variant="onTint" parts={state.path} />
      </Callout>
    );
  }

  return (
    <Callout
      tone="brand"
      title="Recommended breadcrumb"
      actions={
        <>
          <Button variant="primary" size="sm" onClick={() => onChange({ status: 'accepted' })}>
            Accept recommendation
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onChange({ status: 'editing', draft: [...recommendedPath], previous: state })
            }
          >
            Suggest a different breadcrumb
          </Button>
        </>
      }
    >
      <span>Move French door refrigerators directly under Refrigerators and redirect the old URL.</span>
      <PathCrumbs variant="onTint" parts={recommendedPath} />
    </Callout>
  );
}

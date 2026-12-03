import { Fragment } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  Button,
  Card,
  CardHeader,
  CellStack,
  IconButton,
  MatchPill,
  PageMatchPicker,
  Pill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  cn,
  formatNumber,
  truncateMiddle,
} from '@metamenu/ui';
import { shortUrl, type MatchReview } from './matches';

/** "Your page vs. competitor pages": confirm, change or reject the page matched on each site. */
export function PageMatchCard({ review }: { review: MatchReview }) {
  const {
    matches,
    decisions,
    picking,
    setPicking,
    setDecision,
    stateOf,
    pageOf,
    applyChoice,
    toReview,
  } = review;

  return (
    <Card aria-label="Page match">
      <CardHeader
        size="md"
        className="pt-[22px] pb-4"
        title="Your page vs. competitor pages"
        description="We matched the closest page on each competitor's site. Confirm or change a match and the structure comparison below follows it."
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
                      primaryClassName={cn('text-ink', m.you ? 'font-semibold' : 'font-medium')}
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
                      primaryClassName={cn('text-ink', m.you ? 'font-semibold' : 'font-medium')}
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
                  <TableCell align="right" strikeWhenDim className={cn(m.you && 'font-semibold')}>
                    {formatNumber(page.traffic)}
                  </TableCell>
                  <TableCell align="right" strikeWhenDim className={cn(m.you && 'font-semibold')}>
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
  );
}

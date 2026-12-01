// "Your page vs. competitor pages": which page on each site stands for this subcategory, and the
// reviewer's decisions on those matches. The KPI tiles, the match card and the structure card all read it.
import { useMemo, useState } from 'react';
import type { MatchChoice, MatchState } from '@metamenu/ui';
import type { Project, SubcategoryDetail, SubcategoryPage as ApiPage } from '../../api/types';

/** AI matches at or above this confidence are accepted automatically; below it they need a review. */
export const autoMatchThreshold = 90;
/** How many other pages of the same site to offer when changing a match. */
const maxCandidates = 8;

export interface PageOption {
  pageId: number;
  name: string;
  url: string;
  breadcrumb: string[];
  traffic: number;
  rankingKeywords: number | null;
}

export interface PageMatch {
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

export type Decision =
  { kind: 'confirmed' } | { kind: 'rejected' } | { kind: 'changed'; page: PageOption };

export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');

/** A short display name for a page: the last breadcrumb level, or the last part of its path. */
function pageName(p: ApiPage): string {
  const crumb = p.breadcrumb.at(-1);
  if (crumb) return crumb;
  const path = new URL(p.url).pathname.split('/').filter(Boolean);
  return path.at(-2)?.replace(/-/g, ' ') ?? p.url;
}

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

/** The client's page, then each competitor's best match, in project order. */
export function buildMatches(project: Project, pages: ApiPage[]): PageMatch[] {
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

/**
 * The matches plus the reviewer's decisions on them. Decisions live in the browser for now (there's
 * no endpoint for them yet), so they reset when you open another subcategory.
 */
export function useMatchReview(project: Project, detail: SubcategoryDetail) {
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const matches = useMemo(() => buildMatches(project, detail.pages), [project, detail.pages]);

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

  const you = matches[0]!;
  /** Competitor matches still in play (not rejected), with the page currently chosen, in project order. */
  const competitors = matches
    .filter((m) => !m.you)
    .map((m) => ({ ...m, page: stateOf(m) === 'rejected' ? null : pageOf(m) }));

  return {
    matches,
    you,
    competitors,
    decisions,
    picking,
    setPicking,
    setDecision,
    stateOf,
    pageOf,
    applyChoice,
    toReview: matches.filter((m) => m.page && stateOf(m) === 'review').length,
  };
}

export type MatchReview = ReturnType<typeof useMatchReview>;

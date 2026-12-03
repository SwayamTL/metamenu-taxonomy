// A tiny in-memory stand-in for the FastAPI backend, installed as `fetch` in setup.ts.
// Shapes follow src/api/types.ts. Plan items are kept in memory so "Add to plan" round-trips.
// Every call is logged in `requests`, so tests can check which requests a click caused.
import type {
  Kpi,
  Overview,
  PageRow,
  PageRowCell,
  PlanItem,
  Proposal,
  SiteSummary,
  Project,
  Recommendation,
  SchemaAudit,
  SubcategoryDetail,
  SubcategoryNode,
} from '../api/types';

export const project: Project = {
  id: 1,
  name: 'Target – Kitchen Appliances',
  client: { id: 2, domain_name: 'target.com', name: 'Target' },
  competitors: [
    { id: 1, domain_name: 'bestbuy.com', name: 'Best Buy' },
    { id: 3, domain_name: 'walmart.com', name: 'Walmart' },
  ],
  root_subcategory: { id: 1, name: 'Kitchen Appliances' },
};

const noKeywords = {
  keywords: 0,
  search_volume: 0,
  client_ranked: 0,
  gap_keywords: 0,
  gap_volume: 0,
  client_best_position: null,
};

const node = (
  id: number,
  name: string,
  level: number,
  status: SubcategoryNode['status'],
): SubcategoryNode => ({
  id,
  parent_id: level ? 1 : null,
  name,
  display_name: name,
  source: 'client_site',
  placement: 'same',
  url: `https://www.target.com/c/${name.toLowerCase().replace(/ /g, '-')}`,
  code: null,
  product_type_id: null,
  child_count: level ? 0 : 4,
  level,
  client_has_page: status !== 'gap',
  status,
  coverage: [
    {
      site_id: 2,
      role: 'client',
      pages: status === 'gap' ? 0 : 2,
      collections: status === 'gap' ? 0 : 1,
      ranking_pages: status === 'gap' ? 0 : 1,
      traffic: status === 'gap' ? 0 : 1000,
      ranking_keywords: status === 'gap' ? 0 : 40,
    },
    {
      site_id: 1,
      role: 'competitor',
      pages: 5,
      collections: 3,
      ranking_pages: 4,
      traffic: 4000,
      ranking_keywords: 120,
    },
    {
      site_id: 3,
      role: 'competitor',
      pages: 1,
      collections: 1,
      ranking_pages: 1,
      traffic: 300,
      ranking_keywords: 15,
    },
  ],
  keywords: noKeywords,
});

const tree = [
  node(1, 'Kitchen Appliances', 0, null),
  node(70, 'Microwave Ovens', 1, 'potential'),
  node(94, 'Refrigerators', 1, 'gap'),
  // Target calls this node by another name; the second one is our proposal, not on Target's site.
  { ...node(45, 'Espresso Makers', 1, 'performing'), display_name: 'Espresso Machines' },
  {
    ...node(200, 'Breakfast Sandwich Makers', 1, 'performing'),
    source: 'ai' as const,
    placement: 'added' as const,
    url: null,
  },
  // On Target's menu, but no site has a page mapped to it: the Category screen's empty state.
  {
    ...node(300, 'Waffle Makers', 1, null),
    client_has_page: false,
    coverage: [
      {
        site_id: 2,
        role: 'client' as const,
        pages: 0,
        collections: 0,
        ranking_pages: 0,
        traffic: 0,
        ranking_keywords: 0,
      },
      {
        site_id: 1,
        role: 'competitor' as const,
        pages: 0,
        collections: 0,
        ranking_pages: 0,
        traffic: 0,
        ranking_keywords: 0,
      },
      {
        site_id: 3,
        role: 'competitor' as const,
        pages: 0,
        collections: 0,
        ranking_pages: 0,
        traffic: 0,
        ranking_keywords: 0,
      },
    ],
  },
];

const page = (
  subcategory_id: number,
  page_id: number,
  site_id: number,
  traffic: number,
  confidence: number,
  breadcrumb: string[],
  url: string,
) => ({
  subcategory: {
    id: subcategory_id,
    name: subcategory_id === 70 ? 'Microwave Ovens' : 'Refrigerators',
  },
  page_id,
  site_id,
  site_name: site_id === 2 ? 'Target' : site_id === 1 ? 'Best Buy' : 'Walmart',
  role: site_id === 2 ? ('client' as const) : ('competitor' as const),
  url,
  breadcrumb,
  confidence,
  is_primary: true,
  is_filtered: false,
  traffic,
  ranking_keywords: 100,
});

/** Schema markup for a subcategory: Target's page wasn't read (inferred), Best Buy has none, Walmart's was read. */
const schemaAudit = (id: number): SchemaAudit => {
  const types = [
    ['CollectionPage', 'Defines the page as a category page', 'High', false],
    ['ItemList', 'Helps Google understand grouped products and their order', 'High', false],
    ['FAQPage', 'Answers buying questions for AI answers and shoppers', 'Medium', false],
    ['BreadcrumbList', 'Shows where the page sits in your site', 'High', true],
  ] as const;
  return {
    subcategory_id: id,
    pages: [
      {
        site_id: 2,
        role: 'client',
        page_id: 700,
        url: 'https://www.target.com/c/x',
        scrape_status: 'ok_no_jsonld',
        checked: false,
      },
      {
        site_id: 1,
        role: 'competitor',
        page_id: null,
        url: null,
        scrape_status: null,
        checked: false,
      },
      {
        site_id: 3,
        role: 'competitor',
        page_id: 701,
        url: 'https://www.walmart.com/browse/x',
        scrape_status: 'ok',
        checked: true,
      },
    ],
    types: types.map(([name, purpose, priority, onTarget]) => ({
      name,
      purpose,
      priority,
      statuses: [
        {
          site_id: 2,
          status: onTarget ? 'present' : 'missing',
          basis: 'site',
          reference_pages: 28,
          reference_with_type: onTarget ? 28 : 0,
        },
        { site_id: 1, status: 'no_page', basis: null },
        { site_id: 3, status: name === 'FAQPage' ? 'missing' : 'present', basis: 'page' },
      ],
    })),
  };
};

const details: Record<number, SubcategoryDetail> = {
  // Our proposal (not on Target's site): Walmart has a page, Target none.
  200: {
    id: 200,
    name: 'Breakfast Sandwich Makers',
    display_name: 'Breakfast Sandwich Makers',
    source: 'ai',
    placement: 'added',
    url: null,
    code: null,
    product_type_id: null,
    parent: { id: 1, name: 'Kitchen Appliances' },
    children: [],
    status: 'gap',
    keywords: noKeywords,
    positions: [],
    pages: [
      {
        subcategory: { id: 200, name: 'Breakfast Sandwich Makers' },
        page_id: 900,
        site_id: 3,
        site_name: 'Walmart',
        role: 'competitor',
        url: 'https://www.walmart.com/browse/breakfast-sandwich-makers/4044_90546',
        breadcrumb: ['Home', 'Kitchen', 'Breakfast Sandwich Makers'],
        confidence: 0.9,
        is_primary: true,
        is_filtered: false,
        traffic: 640,
        ranking_keywords: 30,
      },
    ],
  },
  // On Target's menu, but no site has a page for it and it has no keywords: the empty state.
  300: {
    id: 300,
    name: 'Waffle Makers',
    display_name: 'Waffle Makers',
    source: 'client_site',
    placement: 'same',
    url: null,
    code: null,
    product_type_id: null,
    parent: { id: 1, name: 'Kitchen Appliances' },
    children: [],
    status: null,
    keywords: noKeywords,
    positions: [],
    pages: [],
  },
  70: {
    id: 70,
    name: 'Microwave Ovens',
    display_name: 'Microwave Ovens',
    source: 'client_site',
    placement: 'same',
    url: 'https://www.target.com/c/microwave-ovens',
    code: null,
    product_type_id: null,
    parent: { id: 1, name: 'Kitchen Appliances' },
    children: [],
    status: 'potential',
    keywords: { ...noKeywords, keywords: 2, client_ranked: 1, client_best_position: 17 },
    positions: [
      { site_id: 2, role: 'client', keywords_ranked: 1, avg_position: 17 },
      { site_id: 1, role: 'competitor', keywords_ranked: 2, avg_position: 3.5 },
      { site_id: 3, role: 'competitor', keywords_ranked: 2, avg_position: 8 },
    ],
    pages: [
      page(
        70,
        10,
        2,
        1458,
        1,
        ['Target', 'Kitchen & Dining', 'Kitchen Appliances', 'Microwave Ovens'],
        'https://www.target.com/c/microwave-ovens',
      ),
      page(70, 20, 1, 2682, 0.97, [], 'https://www.bestbuy.com/site/microwaves/abcat0903000.c'),
      page(
        70,
        21,
        1,
        1762,
        0.95,
        ['Best Buy', 'Appliances', 'Microwaves', 'Countertop Microwaves'],
        'https://www.bestbuy.com/site/microwaves/countertop-microwaves/pcmcat1.c',
      ),
      page(
        70,
        30,
        3,
        500,
        0.8,
        ['Kitchen', 'Microwaves'],
        'https://www.walmart.com/browse/microwaves/1',
      ),
    ],
  },
  94: {
    id: 94,
    name: 'Refrigerators',
    display_name: 'Refrigerators',
    source: 'client_site',
    placement: 'same',
    url: null,
    code: null,
    product_type_id: null,
    parent: { id: 1, name: 'Kitchen Appliances' },
    children: [],
    status: 'gap',
    keywords: noKeywords,
    positions: [
      { site_id: 2, role: 'client', keywords_ranked: 0, avg_position: null },
      { site_id: 1, role: 'competitor', keywords_ranked: 0, avg_position: null },
      { site_id: 3, role: 'competitor', keywords_ranked: 0, avg_position: null },
    ],
    pages: [
      page(94, 40, 1, 18661, 1, [], 'https://www.bestbuy.com/site/refrigerators/abcat0901000.c'),
    ],
  },
};

// Page-level rows. Cells in project order: Target (2), Best Buy (1), Walmart (3).
const cell = (
  site_id: number,
  page_id: number | null,
  traffic: number | null = null,
  ranking_keywords: number | null = 10,
): PageRowCell =>
  page_id === null
    ? {
        site_id,
        page_id: null,
        url: null,
        traffic: null,
        ranking_keywords: null,
        pages: 0,
        is_filtered: null,
        row_traffic: null,
      }
    : {
        site_id,
        page_id,
        url: `https://www.${site_id === 2 ? 'target' : site_id === 1 ? 'bestbuy' : 'walmart'}.com/c/page-${page_id}`,
        traffic,
        ranking_keywords,
        pages: 1,
        is_filtered: false,
        row_traffic: traffic,
      };

const pageRow = (
  id: number,
  name: string,
  status: PageRow['status'],
  keyword: string,
  cells: PageRowCell[],
  topic: PageRow['topic'] = null,
): PageRow => ({
  key: topic ? `${id}:${topic.key}` : String(id),
  subcategory: { id, name, display_name: name },
  title: topic ? `${topic.label} ${name}` : name,
  topic,
  status,
  main_keyword: keyword,
  main_keyword_volume: topic ? null : 1000,
  cells,
});

const pageRows: Record<number, PageRow[]> = {
  70: [
    // Best Buy leads, 1,224 ahead of Target.
    pageRow(70, 'Microwave Ovens', 'potential', 'microwave oven', [
      cell(2, 10, 1458),
      cell(1, 20, 2682),
      cell(3, 30, 500),
    ]),
    // A topic inside Microwave Ovens: Target's Panasonic brand filter (3 pages) leads Best Buy's.
    pageRow(
      70,
      'Microwave Ovens',
      'performing',
      'panasonic microwave',
      [
        { ...cell(2, 14, 400), pages: 3, row_traffic: 460, is_filtered: true },
        cell(1, 24, 120),
        cell(3, null),
      ],
      { key: 'panasonic', label: 'Panasonic', facet_type: 'brand' },
    ),
    // Target leads: gap 0.
    pageRow(74, 'Solo Microwaves', 'performing', 'solo microwave', [
      cell(2, 13, 300),
      cell(1, 23, 100),
      cell(3, null),
    ]),
    pageRow(71, 'Countertop Microwaves', 'potential', 'countertop microwave', [
      cell(2, 11, 900),
      cell(1, 21, 1762),
      cell(3, null),
    ]),
    // A Target page that earns no traffic, and a Best Buy page with no traffic data.
    pageRow(72, 'Over-the-Range Microwaves', 'not-ranking', 'over the range microwave', [
      cell(2, 12, 0, 0),
      cell(1, 22, null),
      cell(3, 31, 350),
    ]),
    // Only Walmart has a page.
    pageRow(73, 'Built-in Microwaves', 'gap', 'built in microwave', [
      cell(2, null),
      cell(1, null),
      cell(3, 32, 210),
    ]),
  ],
  94: [
    pageRow(94, 'Refrigerators', 'gap', 'refrigerator', [
      cell(2, null),
      cell(1, 40, 18661),
      cell(3, null),
    ]),
  ],
};

const gapRec: Omit<Recommendation, 'in_plan'> = {
  id: 17,
  rec_type: 'content_gap',
  action_type: 'new_page',
  subcategory: { id: 94, name: 'Refrigerators' },
  page_id: null,
  proposed_name: null,
  title: 'Create a category page for Refrigerators',
  evidence: 'Best Buy ranks with 59 pages, 47,694 visits a month',
  score: 47694,
  source: 'rule',
  status: 'suggested',
  details: {},
  run_id: 1,
};

const months = Array.from({ length: 24 }, (_, i) => {
  const m = new Date(Date.UTC(2024, 11 + i, 1));
  return m.toISOString().slice(0, 10);
});

/** A series of 24 months running evenly from `from` to `to`. */
const ramp = (from: number, to: number) =>
  months.map((_, i) => Math.round(from + ((to - from) * i) / 23));

const kpi = (
  key: string,
  label: string,
  value: number | null,
  history: number[] | null,
  extra: Partial<Kpi> = {},
): Kpi => ({
  key,
  label,
  info: `How the site does on ${label.toLowerCase()}`,
  value,
  change: null,
  split: false,
  change_unit: 'percent',
  history,
  ...extra,
});

// 14.7M falling to 8M: a range far from zero, so the axis shouldn't start at 0.
const organicKeywords = kpi(
  'organic_keywords',
  'Organic keywords',
  8_000_000,
  ramp(14_700_000, 8_000_000),
  {
    change: { percent: -45.6, direction: 'down', compared_to: '2025-11-01' },
  },
);
const keywordCallout = {
  key: 'organic_keywords_drop',
  text: 'Organic keywords fell from 14.7M to 8M since November 2025.',
  action: 'View keywords',
};

/** The team's site sheet (Ahrefs, the Baby build): every tile has history, no organic/paid split. */
function sheetOverview(): Overview {
  const total = ramp(71_891_823, 58_484_081);
  return {
    site: project.client,
    role: 'client',
    month: '2026-11-01',
    source: 'Ahrefs (team site sheet)',
    kpis: [
      kpi('total_traffic', 'Total traffic', 58_484_081, total, {
        change: { percent: -6.9, direction: 'down', compared_to: '2025-11-01' },
      }),
      kpi('authority_score', 'Authority score', 91, ramp(89, 91), { change_unit: 'points' }),
      kpi('ranking_pages', 'Ranking pages', 2_210_703, ramp(3_123_241, 2_210_703)),
      kpi('category_pages', 'Category pages', 393_577, ramp(654_616, 393_577)),
      organicKeywords,
      kpi('paid_keywords', 'Paid keywords', 2881, ramp(3307, 2881), {
        change: { percent: -17.3, direction: 'down', compared_to: '2025-11-01' },
      }),
      kpi('backlinks', 'Backlinks', 46_124_469, ramp(64_664_152, 46_124_469)),
      kpi('referring_domains', 'Referring domains', 263_918, ramp(264_299, 263_918)),
    ],
    traffic_split: null,
    traffic: { months, total, organic: null, paid: null },
    callouts: [
      {
        key: 'referring_domains_drop',
        text: 'Referring domains fell from 448K to 412K since November 2025.',
        action: 'View referring domains',
      },
      keywordCallout,
    ],
  };
}

/** DataForSEO history (the Kitchen build): organic/paid split, no backlink or page numbers. */
function splitOverview(): Overview {
  const organic = months.map((_, i) => 60_000_000 + i * 1_000_000);
  const paid = months.map(() => 2_000);
  const total = organic.map((o, i) => o + paid[i]!);
  return {
    site: project.client,
    role: 'client',
    month: '2026-11-01',
    source: 'DataForSEO Labs historical_rank_overview (estimate, US Google)',
    kpis: [
      kpi('total_traffic', 'Total traffic', 55_727_425, total, {
        change: { percent: -13.8, direction: 'down', compared_to: '2025-11-01' },
        split: true,
      }),
      kpi('authority_score', 'Authority score', null, null, { change_unit: 'points' }),
      kpi('category_pages', 'Category pages', 8445, null),
      organicKeywords,
    ],
    traffic_split: { organic: 99.9, paid: 0.1 },
    traffic: { months, total, organic, paid },
    callouts: [keywordCallout],
  };
}

/** Which source the fake Overview answers from; tests flip it, resetFakeApi puts it back. */
export const fakeOverview = { source: 'sheet' as 'sheet' | 'dataforseo' };

const summary = (
  site: SiteSummary['site'],
  traffic: number,
  rankingPages: number | null,
): SiteSummary => ({
  site,
  role: site.id === project.client.id ? 'client' : 'competitor',
  mapped_pages: 0,
  subcategories_covered: 0,
  page_traffic: 0,
  keywords_top50: 0,
  keywords_top10: 0,
  avg_position: null,
  stats_month: '2026-11-01',
  total_traffic: traffic,
  organic_traffic: null,
  ranking_pages: rankingPages,
});

// Client first, then competitors in project order, as the API returns them.
const competitors: SiteSummary[] = [
  summary(project.client, 58_484_081, 2_210_703),
  summary(project.competitors[0]!, 19_289_883, null),
  summary(project.competitors[1]!, 96_380_126, null),
];

let planItems: PlanItem[] = [];
let nextPlanId = 1;
/** Proposals someone dismissed (they leave the tree and the proposals list). */
const dismissed = new Set<number>();

/** The one proposal: Breakfast Sandwich Makers (node 200), under the root. State derives from the plan, as in the API. */
export const PROPOSAL_ID = 200;
function proposal(): Proposal {
  const item = planItems.find(
    (p) => p.subcategory_id === PROPOSAL_ID && p.action_type === 'new_page',
  );
  return {
    id: PROPOSAL_ID,
    name: 'Breakfast Sandwich Makers',
    parent: { id: 1, name: 'Kitchen Appliances', display_name: 'Kitchen Appliances' },
    state: dismissed.has(PROPOSAL_ID) ? 'dismissed' : item ? 'accepted' : 'proposed',
    created_at: '2026-12-03T10:00:00Z',
    dismissed_at: dismissed.has(PROPOSAL_ID) ? '2026-12-03T11:00:00Z' : null,
    recommendation_id: null,
    title: 'Create a category page for Breakfast Sandwich Makers',
    evidence: 'Walmart ranks with 3 pages, 640 visits a month. Not a type in the taxonomy yet',
    score: 640,
    plan_item_id: item?.id ?? null,
    sites: [
      {
        site_id: 2,
        role: 'client',
        pages: 0,
        collections: 0,
        traffic: 0,
        main_url: null,
        top_keyword: null,
      },
      {
        site_id: 1,
        role: 'competitor',
        pages: 0,
        collections: 0,
        traffic: 0,
        main_url: null,
        top_keyword: null,
      },
      {
        site_id: 3,
        role: 'competitor',
        pages: 3,
        collections: 1,
        traffic: 640,
        main_url: 'https://www.walmart.com/browse/breakfast-sandwich-makers/4044_90546',
        top_keyword: 'breakfast sandwich maker',
      },
    ],
  };
}

/** A plan item as the API returns it; pass what the test cares about. */
export const planItem = (over: Partial<PlanItem> & Pick<PlanItem, 'subcategory_id'>): PlanItem => ({
  id: nextPlanId++,
  project_id: 1,
  action_type: 'new_page',
  proposed_name: null,
  page_id: null,
  recommendation_id: null,
  recommendation: 'Do something',
  evidence: null,
  status: 'todo',
  owner: null,
  source: 'human',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  ...over,
});

/** Start a test with these plan items on the server. */
export function seedPlanItems(items: PlanItem[]) {
  planItems = [...items];
}

/** "GET /projects/1/subcategories", in call order. */
export const requests: string[] = [];
/** Requests (e.g. "POST /projects/1/plan-items") that answer 500 until reset. */
export const failing = new Set<string>();
/** Requests that answer 404 until reset (e.g. the overview before any site data is loaded). */
export const missing = new Set<string>();

export function resetFakeApi() {
  planItems = [];
  dismissed.clear();
  nextPlanId = 1;
  requests.length = 0;
  failing.clear();
  missing.clear();
  fakeOverview.source = 'sheet';
}

/** How many logged requests match `call` exactly ("GET /projects/1/overview"). */
export const countRequests = (call: string) => requests.filter((r) => r === call).length;

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request =
    input instanceof Request ? input : new Request(new URL(String(input), 'http://test'), init);
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;
  const call = `${method} ${path}`;
  requests.push(call);
  if (failing.has(call)) return json({ detail: 'The fake server failed on purpose' }, 500);
  if (missing.has(call)) return json({ detail: 'No site_stats for target.com yet' }, 404);

  if (path === '/projects') return json([project]);
  if (path === '/projects/1') return json(project);
  if (/^\/projects\/\d+$/.test(path)) return json({ detail: 'Project not found' }, 404);
  if (path === '/projects/1/subcategories') return json(tree.filter((n) => !dismissed.has(n.id)));
  if (path === '/projects/1/proposals') {
    const all = url.searchParams.get('include_dismissed') === 'true';
    return json(dismissed.has(PROPOSAL_ID) && !all ? [] : [proposal()]);
  }
  const decide = /^\/projects\/1\/proposals\/(\d+)\/(accept|dismiss|restore)$/.exec(path);
  if (decide && method === 'POST') {
    if (Number(decide[1]) !== PROPOSAL_ID) return json({ detail: 'Not a proposal' }, 404);
    const p = proposal();
    if (decide[2] === 'accept') {
      if (p.state === 'dismissed') return json({ detail: 'dismissed; restore it first' }, 422);
      if (p.state === 'proposed') {
        planItems.push(
          planItem({
            subcategory_id: PROPOSAL_ID,
            recommendation: p.title!,
            evidence: p.evidence,
            source: 'ai',
          }),
        );
      }
    } else if (decide[2] === 'dismiss') {
      if (p.state === 'accepted') return json({ detail: 'is in the action plan' }, 422);
      dismissed.add(PROPOSAL_ID);
    } else {
      dismissed.delete(PROPOSAL_ID);
    }
    return json(proposal());
  }
  if (path === '/projects/1/overview')
    return json(fakeOverview.source === 'sheet' ? sheetOverview() : splitOverview());
  if (path === '/projects/1/competitors') return json(competitors);
  const sub = /^\/projects\/1\/subcategories\/(\d+)$/.exec(path);
  if (sub) {
    const d = dismissed.has(Number(sub[1])) ? undefined : details[Number(sub[1])];
    return d ? json(d) : json({ detail: 'Subcategory not found' }, 404);
  }
  const rows = /^\/projects\/1\/subcategories\/(\d+)\/page-rows$/.exec(path);
  if (rows) {
    const id = Number(rows[1]);
    return details[id] ? json(pageRows[id] ?? []) : json({ detail: 'Subcategory not found' }, 404);
  }
  const schema = /^\/projects\/1\/subcategories\/(\d+)\/schema$/.exec(path);
  if (schema) {
    const id = Number(schema[1]);
    return details[id] ? json(schemaAudit(id)) : json({ detail: 'Subcategory not found' }, 404);
  }
  if (path === '/projects/1/recommendations') {
    return json([{ ...gapRec, in_plan: planItems.some((p) => p.recommendation_id === gapRec.id) }]);
  }
  if (path === '/projects/1/plan-items' && method === 'GET') return json(planItems);
  if (path === '/projects/1/plan-items' && method === 'POST') {
    const body = (await request.json()) as Partial<PlanItem>;
    // With recommendation_id, everything is copied from it (the one fake recommendation).
    const item = body.recommendation_id
      ? planItem({
          subcategory_id: gapRec.subcategory.id,
          recommendation_id: body.recommendation_id,
          recommendation: body.recommendation ?? gapRec.title,
          evidence: body.evidence ?? gapRec.evidence,
          owner: body.owner ?? null,
          source: 'ai',
        })
      : planItem({ ...body, subcategory_id: body.subcategory_id!, source: 'human' });
    planItems.push(item);
    return json(item, 201);
  }
  const patch = /^\/plan-items\/(\d+)$/.exec(path);
  if (patch && method === 'PATCH') {
    const changes = (await request.json()) as Partial<PlanItem>;
    const item = planItems.find((p) => p.id === Number(patch[1]));
    if (!item) return json({ detail: 'Plan item not found' }, 404);
    Object.assign(item, changes);
    return json(item);
  }
  const del = /^\/plan-items\/(\d+)$/.exec(path);
  if (del && method === 'DELETE') {
    planItems = planItems.filter((p) => p.id !== Number(del[1]));
    return json(null, 204);
  }
  return json({ detail: `No fake for ${method} ${path}` }, 404);
}

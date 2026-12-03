"""
Subcategories screen (the tree with coverage) and Subcategory screen (one subcategory's pages).
Reporting queries are plain SQL in text(): they're easier to read and test in psql than ORM chains.

The tree is several levels deep (Fryers > Air Fryers > Air Fryer Inserts). Every number for a node is rolled
up over its subtree (SUBTREE_CTE), counting each page and keyword once, so a group node like "Fryers" with
no labels of its own still shows its children's pages, traffic, keywords and status. A leaf is unchanged.
A node's status is judged on those same rolled-up numbers, so a pill always agrees with the figures beside it.
The page-level table is the one exception: one row per topic (the node's own page, a brand, a size…: app/topics.py),
each judged on the pages it shows (see page_rows).
"""
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.topics import Topic, page_topic
from app.routers.common import (
    LATEST_KEYWORD_STATS_CTE, PROJECT_TREE_CTE, SUBTREE_CTE, ProjectContext, ensure_subcategory_in_project,
    get_project, node_labels,
)
from app.schemas import (
    KeywordSummary, PageRow, PageRowCell, PageTopic, RankingStatus, SiteCoverage, SitePositions, SubcategoryDetail,
    SubcategoryNode, SubcategoryPage, SubcategoryRef,
)

router = APIRouter(prefix="/projects/{project_id}/subcategories", tags=["subcategories"])

TREE_SQL = PROJECT_TREE_CTE + """
SELECT t.id, t.parent_id, t.name, t.level,
       (SELECT count(*) FROM subcategories c WHERE c.parent_id = t.id AND c.dismissed_at IS NULL) AS child_count
FROM tree t ORDER BY t.level, t.name"""

# Pages per node (rolled up over its subtree) per site. AI primary labels only, so a page counts once.
# pages counts URLs; collections counts retailer collections (a collection's filter variants share one key),
# which is what a shopper would call "a page"; ranking_pages counts the URLs that earn organic traffic (the
# Category screen's "Ranking pages").

COVERAGE_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + """,
labelled AS (
  SELECT DISTINCT st.ancestor_id AS subcategory_id, pp.site_id, pp.role, pp.page_id, pp.est_monthly_traffic,
         pp.ranking_keywords_count, pp.is_filtered, pp.collection_key
  FROM {scope} st
  JOIN project_pages pp ON pp.subcategory_id = st.id
  WHERE pp.project_id = :project_id AND pp.source = 'ai' AND pp.is_primary
)
SELECT subcategory_id, site_id, role, count(*) AS pages,
       count(DISTINCT coalesce(collection_key, page_id::text)) AS collections,
       count(*) FILTER (WHERE est_monthly_traffic > 0) AS ranking_pages,
       coalesce(sum(est_monthly_traffic), 0) AS traffic,
       coalesce(sum(ranking_keywords_count), 0) AS ranking_keywords
FROM labelled
GROUP BY subcategory_id, site_id, role
"""

# Per node (rolled up over its subtree, each keyword once): how many keywords, how much volume,
# and where the client is missing.
KEYWORD_SUMMARY_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + ", " + LATEST_KEYWORD_STATS_CTE + """,
scoped AS (
  SELECT DISTINCT st.ancestor_id AS subcategory_id, ls.keyword_id, ls.as_of, ls.search_volume
  FROM {scope} st
  JOIN keyword_subcategories m ON m.subcategory_id = st.id
  JOIN latest_stats ls ON ls.keyword_id = m.keyword_id
),
kw AS (
  SELECT ls.subcategory_id, ls.keyword_id, ls.search_volume,
         EXISTS (SELECT 1 FROM rankings r WHERE r.keyword_id = ls.keyword_id AND r.as_of = ls.as_of
                 AND r.site_id = :client_site_id)               AS client_ranks,
         (SELECT min(r.position) FROM rankings r WHERE r.keyword_id = ls.keyword_id AND r.as_of = ls.as_of
                 AND r.site_id = :client_site_id)               AS client_position,
         EXISTS (SELECT 1 FROM rankings r WHERE r.keyword_id = ls.keyword_id AND r.as_of = ls.as_of
                 AND r.site_id = ANY(:competitor_site_ids))     AS competitor_ranks
  FROM scoped ls
)
SELECT subcategory_id,
       count(*)                                                   AS keywords,
       coalesce(sum(search_volume), 0)                            AS search_volume,
       count(*) FILTER (WHERE client_ranks)                       AS client_ranked,
       count(*) FILTER (WHERE competitor_ranks AND NOT client_ranks) AS gap_keywords,
       coalesce(sum(search_volume) FILTER (WHERE competitor_ranks AND NOT client_ranks), 0) AS gap_volume,
       min(client_position)                                       AS client_best_position
FROM kw GROUP BY subcategory_id
"""

# Each site's positions over one node's keywords, its subtree included, each keyword once (latest snapshot).
# A missing site ranks for none.
SITE_POSITIONS_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + ", " + LATEST_KEYWORD_STATS_CTE + """,
scoped AS (
  SELECT DISTINCT ls.keyword_id, ls.as_of
  FROM subtree st
  JOIN keyword_subcategories m ON m.subcategory_id = st.id
  JOIN latest_stats ls ON ls.keyword_id = m.keyword_id
  WHERE st.ancestor_id = :subcategory_id
)
SELECT r.site_id, count(*) AS keywords_ranked, round(avg(r.position), 1) AS avg_position
FROM scoped s
JOIN rankings r ON r.keyword_id = s.keyword_id AND r.as_of = s.as_of
WHERE r.site_id = ANY(:site_ids)
GROUP BY r.site_id
"""

# The pages of a node and of every node under it, with the node each page is labelled with.
DETAIL_PAGES_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + """
SELECT pp.subcategory_id, pp.subcategory_name, pp.page_id, pp.site_id, pp.site_name, pp.role, pp.url,
       pp.breadcrumb, pp.confidence, pp.is_primary, pp.is_filtered,
       pp.est_monthly_traffic AS traffic, pp.ranking_keywords_count AS ranking_keywords
FROM subtree st
JOIN project_pages pp ON pp.subcategory_id = st.id
WHERE st.ancestor_id = :subcategory_id AND pp.project_id = :project_id AND pp.source = 'ai'
ORDER BY pp.role, pp.is_primary DESC, pp.is_filtered IS TRUE, pp.est_monthly_traffic DESC NULLS LAST
"""

# Page-level table: every page labelled with a node in the subtree (its own primary labels only, so a page counts
# once), with what app/topics.py needs to tell which topic it is about.
PAGE_ROW_PAGES_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + """
SELECT pp.subcategory_id, pp.site_id, pp.page_id, pp.url, pp.est_monthly_traffic AS traffic,
       pp.ranking_keywords_count AS ranking_keywords, pp.is_filtered, pp.top_keyword, pp.collection_key,
       p.filter_type, p.filter_value, p.h1[1] AS h1,
       coalesce((SELECT array_agg(ARRAY[f.facet_type, f.value] ORDER BY f.facet_type, f.value)
                 FROM page_facets f WHERE f.page_id = pp.page_id), '{}') AS facets
FROM subtree st
JOIN project_pages pp ON pp.subcategory_id = st.id
JOIN pages p ON p.id = pp.page_id
WHERE st.ancestor_id = :subcategory_id AND pp.project_id = :project_id AND pp.source = 'ai' AND pp.is_primary
"""

# Each node's ancestors' names, the root left out (app/topics.py: their words don't make a topic).
ANCESTOR_NAMES_SQL = """
WITH RECURSIVE up AS (
  SELECT id AS node_id, parent_id FROM subcategories WHERE id = ANY(:ids)
  UNION ALL
  SELECT up.node_id, s.parent_id FROM up JOIN subcategories s ON s.id = up.parent_id
)
SELECT up.node_id, s.name FROM up JOIN subcategories s ON s.id = up.parent_id WHERE s.parent_id IS NOT NULL
"""

# Per node in the subtree: its top keyword by volume, generic before branded.
PAGE_ROW_KEYWORD_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + ", " + LATEST_KEYWORD_STATS_CTE + """
SELECT DISTINCT ON (m.subcategory_id) m.subcategory_id, k.keyword, ls.search_volume
FROM subtree st
JOIN keyword_subcategories m ON m.subcategory_id = st.id
JOIN keywords k ON k.id = m.keyword_id
JOIN latest_stats ls ON ls.keyword_id = k.id
WHERE st.ancestor_id = :subcategory_id
ORDER BY m.subcategory_id, (k.brand IS NOT NULL), ls.search_volume DESC NULLS LAST, k.keyword
"""


# Below this many organic visits a month, a client page counts as earning no traffic ("not ranking").
MIN_TRAFFIC = 10


def ranking_status(client_traffic: int | None, competitor_traffic: list[int], ks: KeywordSummary
                   ) -> RankingStatus | None:
    """The Categories-screen bucket, judged on traffic against the competitors' pages for the same node
    (which traffic figure: see _statuses).
    client_traffic None = the client has no page; competitor_traffic has one entry per competitor that has a page.
      performing  : the client earns at least as much as the best competitor (the client wins ties)
      potential   : the client earns traffic, but a competitor earns more
      not-ranking : the client has a page that earns under MIN_TRAFFIC visits a month
      gap         : no client page, while a competitor has one or ranks for the node's keywords"""
    if client_traffic is not None:
        if client_traffic < MIN_TRAFFIC:
            return "not-ranking"
        return "performing" if client_traffic >= max(competitor_traffic, default=0) else "potential"
    if competitor_traffic or ks.gap_keywords:
        return "gap"
    return None


# {scope} in COVERAGE_SQL / KEYWORD_SUMMARY_SQL: "subtree" rolls a node up over everything under it,
# OWN_ONLY pairs each node with itself, so only its own labels and keywords count.
OWN_ONLY = "(SELECT id AS ancestor_id, id FROM tree)"


def _sql(template: str, own: bool) -> str:
    return template.replace("{scope}", OWN_ONLY if own else "subtree")


def _coverage(db: Session, params: dict, own: bool = False) -> dict[int, dict]:
    """subcategory_id -> site_id -> {pages, traffic, ...}. Sites with no pages are missing."""
    coverage = defaultdict(dict)
    for r in db.execute(text(_sql(COVERAGE_SQL, own)), params).mappings():
        coverage[r["subcategory_id"]][r["site_id"]] = r
    return coverage


def _keyword_summaries(db: Session, params: dict, own: bool = False) -> dict[int, KeywordSummary]:
    return {r["subcategory_id"]: KeywordSummary(**{k: r[k] for k in KeywordSummary.model_fields})
            for r in db.execute(text(_sql(KEYWORD_SUMMARY_SQL, own)), params).mappings()}


def _statuses(project: ProjectContext, rolled_coverage: dict, rolled_keywords: dict) -> dict[int, RankingStatus | None]:
    """subcategory_id -> status.
    The tree (sidebar, All categories, Category, the Subcategory header): every node is judged on the summed
    traffic of ALL its pages and everything under it, the figures those screens show next to the pill, and the
    rule the pipeline's compare_node.csv uses for traffic_leader. (Judging a product type on its main page alone
    made 28 Baby rows contradict their own numbers: Pacifiers said "potential" beside Target 5,191 vs Walmart 3,127.)
    "gap" = the client has no page for the node or anything under it: the rules job's content-gap scope.
    (The page-level table judges its rows on their own pages instead: page_rows.)"""
    per_node, keywords, field = rolled_coverage, rolled_keywords, "traffic"
    out = {}
    for node_id in {*per_node, *keywords}:
        per_site, ks = per_node.get(node_id, {}), keywords.get(node_id, KeywordSummary())
        client = per_site.get(project.client_site_id)
        out[node_id] = ranking_status(int(client[field] or 0) if client else None,
                                      [int(per_site[s][field] or 0) for s in project.competitor_site_ids
                                       if s in per_site], ks)
    return out


def _params(project: ProjectContext) -> dict:
    return {"project_id": project.id, "client_site_id": project.client_site_id,
            "competitor_site_ids": project.competitor_site_ids}


@router.get("", response_model=list[SubcategoryNode])
def subcategory_tree(project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """Every subcategory in the project (flat, with parent_id: the frontend builds the tree)."""
    params = _params(project)

    coverage = _coverage(db, params)                  # subcategory_id -> site_id -> row
    keyword_summary = _keyword_summaries(db, params)
    statuses = _statuses(project, coverage, keyword_summary)

    roles = {project.client_site_id: "client", **{s: "competitor" for s in project.competitor_site_ids}}
    tree = db.execute(text(TREE_SQL), params).mappings().all()
    labels = node_labels(db, [c["id"] for c in tree])
    nodes = []
    for c in tree:
        per_site = coverage.get(c["id"], {})
        ks = keyword_summary.get(c["id"], KeywordSummary())
        client_has_page = project.client_site_id in per_site
        nodes.append(SubcategoryNode(
            id=c["id"], parent_id=c["parent_id"], name=c["name"], level=c["level"], child_count=c["child_count"],
            display_name=labels[c["id"]]["display_name"], placement=labels[c["id"]]["placement"],
            source=labels[c["id"]]["source"],
            url=labels[c["id"]]["url"],
            code=labels[c["id"]]["code"], product_type_id=labels[c["id"]]["product_type_id"],
            client_has_page=client_has_page,
            status=statuses.get(c["id"]),
            coverage=[SiteCoverage(site_id=s, role=roles[s],
                                   pages=per_site[s]["pages"] if s in per_site else 0,
                                   collections=per_site[s]["collections"] if s in per_site else 0,
                                   ranking_pages=per_site[s]["ranking_pages"] if s in per_site else 0,
                                   traffic=per_site[s]["traffic"] if s in per_site else 0,
                                   ranking_keywords=per_site[s]["ranking_keywords"] if s in per_site else 0)
                      for s in project.site_ids],         # every site listed, zeros included
            keywords=ks,
        ))
    return nodes


@router.get("/{subcategory_id}", response_model=SubcategoryDetail)
def subcategory_detail(subcategory_id: int, project: ProjectContext = Depends(get_project),
                    db: Session = Depends(get_db)):
    """One subcategory: its place in the tree and every site's pages for it (AI labels, primary first)."""
    ensure_subcategory_in_project(db, project, subcategory_id)
    cat = db.execute(text("""
        SELECT c.id, c.name, p.id AS parent_id, p.name AS parent_name
        FROM subcategories c LEFT JOIN subcategories p ON p.id = c.parent_id WHERE c.id = :id"""),
        {"id": subcategory_id}).mappings().first()
    if cat is None:
        raise HTTPException(404, f"Subcategory {subcategory_id} not found")
    children = db.execute(text("SELECT id, name FROM subcategories WHERE parent_id = :id AND dismissed_at IS NULL ORDER BY name"),
                          {"id": subcategory_id}).mappings().all()
    labels = node_labels(db, [subcategory_id, *([cat["parent_id"]] if cat["parent_id"] else []),
                              *(c["id"] for c in children)])
    pages = db.execute(text(DETAIL_PAGES_SQL),
                       {"project_id": project.id, "subcategory_id": subcategory_id}).mappings().all()
    params = _params(project)
    keyword_summaries = _keyword_summaries(db, params)
    ks = keyword_summaries.get(subcategory_id, KeywordSummary())
    status = _statuses(project, _coverage(db, params), keyword_summaries).get(subcategory_id)
    ranked = {r["site_id"]: r for r in db.execute(text(SITE_POSITIONS_SQL),
              {"project_id": project.id, "subcategory_id": subcategory_id,
               "site_ids": project.site_ids}).mappings()}
    return SubcategoryDetail(
        id=cat["id"], name=cat["name"],
        display_name=labels[subcategory_id]["display_name"], placement=labels[subcategory_id]["placement"],
        source=labels[subcategory_id]["source"],
        url=labels[subcategory_id]["url"],
        code=labels[subcategory_id]["code"], product_type_id=labels[subcategory_id]["product_type_id"],
        parent=SubcategoryRef(id=cat["parent_id"], name=cat["parent_name"],
                              display_name=labels[cat["parent_id"]]["display_name"]) if cat["parent_id"] else None,
        children=[SubcategoryRef(**c, display_name=labels[c["id"]]["display_name"]) for c in children],
        status=status,
        keywords=ks,
        positions=[SitePositions(site_id=s, role="client" if s == project.client_site_id else "competitor",
                                 keywords_ranked=ranked[s]["keywords_ranked"] if s in ranked else 0,
                                 avg_position=float(ranked[s]["avg_position"]) if s in ranked else None)
                   for s in project.site_ids],
        pages=[SubcategoryPage(
                   subcategory=SubcategoryRef(id=p["subcategory_id"], name=p["subcategory_name"]),
                   **{k: v for k, v in p.items() if k not in ("subcategory_id", "subcategory_name", "confidence")},
                   confidence=float(p["confidence"]) if p["confidence"] is not None else None)
               for p in pages],
    )


@router.get("/{subcategory_id}/page-rows", response_model=list[PageRow])
def page_rows(subcategory_id: int, project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """The page-level table: for every node in this one's subtree (itself included) with pages or keywords of its
    own, one row for the node's own page and one per topic inside it (a brand, a size, a type: app/topics.py) that
    some site earns MIN_TRAFFIC visits a month with. Each site's cell is its best page for the row (unfiltered
    first, then the most traffic); every other page of the node goes in the node's own row, so each page is in
    exactly one row and the rows' page counts add up to the node's. A row's status is judged on its cells, so its
    tab always agrees with them. main_keyword: the node's top keyword for its own row; otherwise (and with no
    keyword data) the top keyword of the client's best page (or the first competitor's), with no volume."""
    ensure_subcategory_in_project(db, project, subcategory_id)
    q = {"project_id": project.id, "subcategory_id": subcategory_id}
    pages = defaultdict(list)
    for r in db.execute(text(PAGE_ROW_PAGES_SQL), q).mappings():
        pages[r["subcategory_id"]].append(dict(r))
    keywords = {r["subcategory_id"]: r for r in db.execute(text(PAGE_ROW_KEYWORD_SQL), q).mappings()}
    own_keywords = _keyword_summaries(db, _params(project), own=True)

    node_ids = list({*pages, *keywords})
    labels = node_labels(db, node_ids)
    names = {r["id"]: r["name"] for r in db.execute(
        text("SELECT id, name FROM subcategories WHERE id = ANY(:ids)"), {"ids": node_ids}).mappings()}
    ancestors = defaultdict(list)
    for r in db.execute(text(ANCESTOR_NAMES_SQL), {"ids": node_ids}).mappings():
        ancestors[r["node_id"]].append(r["name"])

    # Words that make a keyword a site's own ("target car seat"): the project's site names.
    site_words = {w.lower() for (name,) in db.execute(text("SELECT name FROM sites WHERE id = ANY(:ids)"),
                                                     {"ids": project.site_ids}) for w in name.split()}
    rows = []
    for node_id in sorted(node_ids, key=lambda n: (labels[n]["display_name"] or names[n]).lower()):
        node = SubcategoryRef(id=node_id, name=names[node_id], display_name=labels[node_id]["display_name"])
        rows += _node_rows(node, ancestors[node_id], pages.get(node_id, []), keywords.get(node_id),
                           own_keywords.get(node_id, KeywordSummary()), project, site_words)
    return rows


def _traffic_order(p: dict):
    """Most traffic first, pages without traffic data last."""
    return -(p["traffic"] if p["traffic"] is not None else -1), p["page_id"]


def _node_rows(node: SubcategoryRef, ancestors: list[str], pages: list[dict], kw, ks: KeywordSummary, project: ProjectContext,
               site_words: set[str]) -> list[PageRow]:
    """One node's rows: its own row first, then its topics by name."""
    for p in pages:
        p["topic"] = page_topic({**p, "facets": [tuple(f) for f in p["facets"]]}, node.name, site_words,
                               ancestors)

    # The node's own page on each site: a page about the node itself (unfiltered first), else the site's best
    # unfiltered page, else its best page at all, so a site with pages for the node always has a cell here.
    main = {}
    for p in sorted(pages, key=lambda p: (p["is_filtered"] is True, p["topic"] is not None, *_traffic_order(p))):
        main.setdefault(p["site_id"], p)
    main_ids = {p["page_id"] for p in main.values()}

    by_topic: dict[str, list[dict]] = defaultdict(list)
    for p in pages:
        if p["topic"] is not None and p["page_id"] not in main_ids:
            by_topic[p["topic"].key].append(p)
    shown = {k: ps for k, ps in by_topic.items() if max((p["traffic"] or 0) for p in ps) >= MIN_TRAFFIC}
    in_topic = {p["page_id"] for ps in shown.values() for p in ps}

    display = node.display_name or node.name
    rows = []
    own = [p for p in pages if p["page_id"] not in in_topic]
    row = _page_row(node, f"{node.id}", display, None, own, main, ks, project, site_words,
                    kw["keyword"] if kw else None, kw["search_volume"] if kw else None)
    if row:
        rows.append(row)
    topic_rows = []
    for key, ps in shown.items():
        best = {}
        for p in sorted(ps, key=lambda p: (p["is_filtered"] is True, *_traffic_order(p))):
            best.setdefault(p["site_id"], p)
        topic = _row_topic(ps, best, project)
        row = _page_row(node, f"{node.id}:{key}", f"{topic.label} {display}", topic, ps, best, KeywordSummary(),
                        project, site_words, None, None)
        if row:
            topic_rows.append(row)
    return rows + sorted(topic_rows, key=lambda r: r.title.lower())


def _row_topic(ps: list[dict], best: dict, project: ProjectContext) -> Topic:
    """How a topic row is named: by the client's page when it has one, else the first competitor's. Its facet type
    is the first one any of those pages has (Target's "Overnight" type filter names Walmart's facet-less page)."""
    ordered = [best[s] for s in project.site_ids if s in best]
    facet_type = next((p["topic"].facet_type for p in ordered if p["topic"].facet_type), None)
    t = ordered[0]["topic"]
    return Topic(t.key, t.label[:1].upper() + t.label[1:], facet_type)


def _page_row(node: SubcategoryRef, key: str, title: str, topic: Topic | None, ps: list[dict], best: dict,
              ks: KeywordSummary, project: ProjectContext, site_words: set[str],
              keyword: str | None, volume: int | None) -> PageRow | None:
    cells = [_page_cell(s, best.get(s), [p for p in ps if p["site_id"] == s]) for s in project.site_ids]
    client, *competitors = cells
    status = ranking_status(None if client.page_id is None else client.traffic or 0,
                            [c.traffic or 0 for c in competitors if c.page_id is not None], ks)
    if status is None:
        return None
    return PageRow(
        key=key, subcategory=node, title=title, status=status,
        topic=PageTopic(key=topic.key, label=topic.label, facet_type=topic.facet_type) if topic else None,
        main_keyword=keyword or _page_keyword([best[s]["top_keyword"] for s in project.site_ids if s in best],
                                              site_words),
        main_keyword_volume=volume if keyword else None,
        cells=cells,
    )


def _page_keyword(candidates: list, site_words: set[str]) -> str | None:
    """The first page keyword (client first) that doesn't name a project site, else the first one at all."""
    kws = [k for k in candidates if k]
    return next((k for k in kws if not site_words & set(k.lower().split())), kws[0] if kws else None)


def _page_cell(site_id: int, page, row_pages: list[dict]) -> PageRowCell:
    if page is None:
        return PageRowCell(site_id=site_id, page_id=None, url=None, traffic=None, ranking_keywords=None, pages=0,
                           is_filtered=None, row_traffic=None)
    known = [p["traffic"] for p in row_pages if p["traffic"] is not None]
    return PageRowCell(site_id=site_id, page_id=page["page_id"], url=page["url"], traffic=page["traffic"],
                       ranking_keywords=page["ranking_keywords"], pages=len(row_pages),
                       is_filtered=page["is_filtered"], row_traffic=sum(known) if known else None)

"""
Subcategories screen (the tree with coverage) and Subcategory screen (one subcategory's pages).
Reporting queries are plain SQL in text(): they're easier to read and test in psql than ORM chains.

The tree is several levels deep (Fryers > Air Fryers > Air Fryer Inserts). Every number for a node is rolled
up over its subtree (SUBTREE_CTE), counting each page and keyword once, so a group node like "Fryers" with
no labels of its own still shows its children's pages, traffic, keywords and status. A leaf is unchanged.
The one exception is a product type's status: it is judged on its own main page and keywords (see _statuses).
"""
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import (
    LATEST_KEYWORD_STATS_CTE, PROJECT_TREE_CTE, SUBTREE_CTE, ProjectContext, ensure_subcategory_in_project,
    get_project, node_labels,
)
from app.schemas import (
    KeywordSummary, PageRow, PageRowCell, RankingStatus, SiteCoverage, SitePositions, SubcategoryDetail,
    SubcategoryNode, SubcategoryPage, SubcategoryRef,
)

router = APIRouter(prefix="/projects/{project_id}/subcategories", tags=["subcategories"])

TREE_SQL = PROJECT_TREE_CTE + """
SELECT t.id, t.parent_id, t.name, t.level,
       (SELECT count(*) FROM subcategories c WHERE c.parent_id = t.id) AS child_count
FROM tree t ORDER BY t.level, t.name"""

# Pages per node (rolled up over its subtree) per site. AI primary labels only, so a page counts once.
# main_traffic is the site's main page there: its highest-traffic page, the one the page-level table shows
# (PAGE_ROW_PAGES_SQL picks the same page). NULL when none of the pages has traffic data yet.
COVERAGE_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + """,
labelled AS (
  SELECT DISTINCT st.ancestor_id AS subcategory_id, pp.site_id, pp.role, pp.page_id, pp.est_monthly_traffic,
         pp.ranking_keywords_count
  FROM {scope} st
  JOIN project_pages pp ON pp.subcategory_id = st.id
  WHERE pp.project_id = :project_id AND pp.source = 'ai' AND pp.is_primary
)
SELECT subcategory_id, site_id, role, count(*) AS pages, coalesce(sum(est_monthly_traffic), 0) AS traffic,
       max(est_monthly_traffic) AS main_traffic,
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
       pp.breadcrumb, pp.confidence, pp.is_primary,
       pp.est_monthly_traffic AS traffic, pp.ranking_keywords_count AS ranking_keywords
FROM subtree st
JOIN project_pages pp ON pp.subcategory_id = st.id
WHERE st.ancestor_id = :subcategory_id AND pp.project_id = :project_id AND pp.source = 'ai'
ORDER BY pp.role, pp.is_primary DESC, pp.est_monthly_traffic DESC NULLS LAST
"""

# Page-level table: per node in the subtree and site, the site's main page for that node (its own primary
# labels only, so a page counts once) plus how many pages it has there.
PAGE_ROW_PAGES_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + """,
own AS (
  SELECT pp.subcategory_id, pp.site_id, pp.page_id, pp.url, pp.est_monthly_traffic AS traffic,
         pp.ranking_keywords_count AS ranking_keywords,
         count(*) OVER (PARTITION BY pp.subcategory_id, pp.site_id) AS pages
  FROM subtree st
  JOIN project_pages pp ON pp.subcategory_id = st.id
  WHERE st.ancestor_id = :subcategory_id AND pp.project_id = :project_id AND pp.source = 'ai' AND pp.is_primary
)
SELECT DISTINCT ON (subcategory_id, site_id) *
FROM own
ORDER BY subcategory_id, site_id, traffic DESC NULLS LAST, page_id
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


def _statuses(db: Session, project: ProjectContext, params: dict,
              rolled_coverage: dict, rolled_keywords: dict) -> dict[int, RankingStatus | None]:
    """subcategory_id -> status. A product type (a node with its own keywords or labelled pages) is judged on
    its OWN pages and keywords: Target's mini-fridge page doesn't make "Refrigerators" performing. This is the
    same scope the rules job uses for content gaps. It compares each site's MAIN page (its highest-traffic one),
    the page the page-level table shows, so a row's group always agrees with its cells.
    A menu group (Fryers, the root) has nothing of its own, so it is judged on the summed traffic of
    everything under it, the figure the Category table shows."""
    own_coverage = _coverage(db, params, own=True)
    own_keywords = _keyword_summaries(db, params, own=True)
    out = {}
    for node_id in {*rolled_coverage, *rolled_keywords, *own_coverage, *own_keywords}:
        if node_id in own_coverage or node_id in own_keywords:
            per_site, ks = own_coverage.get(node_id, {}), own_keywords.get(node_id, KeywordSummary())
            field = "main_traffic"
        else:
            per_site, ks = rolled_coverage.get(node_id, {}), rolled_keywords.get(node_id, KeywordSummary())
            field = "traffic"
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
    statuses = _statuses(db, project, params, coverage, keyword_summary)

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
            client_has_page=client_has_page,
            status=statuses.get(c["id"]),
            coverage=[SiteCoverage(site_id=s, role=roles[s],
                                   pages=per_site[s]["pages"] if s in per_site else 0,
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
    children = db.execute(text("SELECT id, name FROM subcategories WHERE parent_id = :id ORDER BY name"),
                          {"id": subcategory_id}).mappings().all()
    labels = node_labels(db, [subcategory_id, *([cat["parent_id"]] if cat["parent_id"] else []),
                              *(c["id"] for c in children)])
    pages = db.execute(text(DETAIL_PAGES_SQL),
                       {"project_id": project.id, "subcategory_id": subcategory_id}).mappings().all()
    params = _params(project)
    keyword_summaries = _keyword_summaries(db, params)
    ks = keyword_summaries.get(subcategory_id, KeywordSummary())
    status = _statuses(db, project, params, _coverage(db, params), keyword_summaries).get(subcategory_id)
    ranked = {r["site_id"]: r for r in db.execute(text(SITE_POSITIONS_SQL),
              {"project_id": project.id, "subcategory_id": subcategory_id,
               "site_ids": project.site_ids}).mappings()}
    return SubcategoryDetail(
        id=cat["id"], name=cat["name"],
        display_name=labels[subcategory_id]["display_name"], placement=labels[subcategory_id]["placement"],
        source=labels[subcategory_id]["source"],
        url=labels[subcategory_id]["url"],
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
    """The page-level table: one row per subcategory in this one's subtree (itself included) that has its own
    pages or keywords, with each site's main page for it. The row's status says which tab it belongs in."""
    ensure_subcategory_in_project(db, project, subcategory_id)
    q = {"project_id": project.id, "subcategory_id": subcategory_id}
    pages = defaultdict(dict)
    for r in db.execute(text(PAGE_ROW_PAGES_SQL), q).mappings():
        pages[r["subcategory_id"]][r["site_id"]] = r
    keywords = {r["subcategory_id"]: r for r in db.execute(text(PAGE_ROW_KEYWORD_SQL), q).mappings()}

    params = _params(project)
    statuses = _statuses(db, project, params, _coverage(db, params), _keyword_summaries(db, params))
    node_ids = [n for n in {*pages, *keywords} if statuses.get(n)]
    labels = node_labels(db, node_ids)
    names = {r["id"]: r["name"] for r in db.execute(
        text("SELECT id, name FROM subcategories WHERE id = ANY(:ids)"), {"ids": node_ids}).mappings()}

    rows = []
    for node_id in sorted(node_ids, key=lambda n: labels[n]["display_name"]):
        kw = keywords.get(node_id)
        rows.append(PageRow(
            subcategory=SubcategoryRef(id=node_id, name=names[node_id], display_name=labels[node_id]["display_name"]),
            status=statuses[node_id],
            page_type="collection",
            main_keyword=kw["keyword"] if kw else None,
            main_keyword_volume=kw["search_volume"] if kw else None,
            cells=[_page_cell(site_id, pages[node_id].get(site_id)) for site_id in project.site_ids],
        ))
    return rows


def _page_cell(site_id: int, page) -> PageRowCell:
    if page is None:
        return PageRowCell(site_id=site_id, page_id=None, url=None, traffic=None, ranking_keywords=None, pages=0)
    return PageRowCell(site_id=site_id, page_id=page["page_id"], url=page["url"], traffic=page["traffic"],
                       ranking_keywords=page["ranking_keywords"], pages=page["pages"])

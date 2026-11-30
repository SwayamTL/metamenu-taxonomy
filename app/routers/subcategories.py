"""
Subcategories screen (the tree with coverage) and Subcategory screen (one subcategory's pages).
Reporting queries are plain SQL in text(): they're easier to read and test in psql than ORM chains.
"""
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import (
    LATEST_KEYWORD_STATS_CTE, PROJECT_TREE_CTE, ProjectContext, ensure_subcategory_in_project, get_project,
)
from app.schemas import SubcategoryDetail, SubcategoryNode, SubcategoryPage, SubcategoryRef, KeywordSummary, SiteCoverage

router = APIRouter(prefix="/projects/{project_id}/subcategories", tags=["subcategories"])

TREE_SQL = PROJECT_TREE_CTE + "SELECT id, parent_id, name, level FROM tree ORDER BY level, name"

# Pages per subcategory per site. AI primary labels only, so every page counts once (same as the rules).
COVERAGE_SQL = """
SELECT subcategory_id, site_id, role, count(*) AS pages, coalesce(sum(est_monthly_traffic), 0) AS traffic
FROM project_pages
WHERE project_id = :project_id AND source = 'ai' AND is_primary
GROUP BY subcategory_id, site_id, role
"""

# Per subcategory: how many keywords, how much volume, and where the client is missing.
KEYWORD_SUMMARY_SQL = PROJECT_TREE_CTE + ", " + LATEST_KEYWORD_STATS_CTE + """,
kw AS (
  SELECT m.subcategory_id, ls.keyword_id, ls.search_volume,
         EXISTS (SELECT 1 FROM rankings r WHERE r.keyword_id = ls.keyword_id AND r.as_of = ls.as_of
                 AND r.site_id = :client_site_id)               AS client_ranks,
         EXISTS (SELECT 1 FROM rankings r WHERE r.keyword_id = ls.keyword_id AND r.as_of = ls.as_of
                 AND r.site_id = ANY(:competitor_site_ids))     AS competitor_ranks
  FROM tree t
  JOIN keyword_subcategories m ON m.subcategory_id = t.id
  JOIN latest_stats ls ON ls.keyword_id = m.keyword_id
)
SELECT subcategory_id,
       count(*)                                                   AS keywords,
       coalesce(sum(search_volume), 0)                            AS search_volume,
       count(*) FILTER (WHERE client_ranks)                       AS client_ranked,
       count(*) FILTER (WHERE competitor_ranks AND NOT client_ranks) AS gap_keywords,
       coalesce(sum(search_volume) FILTER (WHERE competitor_ranks AND NOT client_ranks), 0) AS gap_volume
FROM kw GROUP BY subcategory_id
"""


@router.get("", response_model=list[SubcategoryNode])
def subcategory_tree(project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """Every subcategory in the project (flat, with parent_id: the frontend builds the tree)."""
    params = {"project_id": project.id, "client_site_id": project.client_site_id,
              "competitor_site_ids": project.competitor_site_ids}

    coverage = defaultdict(dict)                      # subcategory_id -> site_id -> row
    for r in db.execute(text(COVERAGE_SQL), params).mappings():
        coverage[r["subcategory_id"]][r["site_id"]] = r
    keyword_summary = {r["subcategory_id"]: r for r in db.execute(text(KEYWORD_SUMMARY_SQL), params).mappings()}

    roles = {project.client_site_id: "client", **{s: "competitor" for s in project.competitor_site_ids}}
    nodes = []
    for c in db.execute(text(TREE_SQL), params).mappings():
        per_site = coverage.get(c["id"], {})
        ks = keyword_summary.get(c["id"])
        nodes.append(SubcategoryNode(
            id=c["id"], parent_id=c["parent_id"], name=c["name"], level=c["level"],
            client_has_page=project.client_site_id in per_site,
            coverage=[SiteCoverage(site_id=s, role=roles[s],
                                   pages=per_site[s]["pages"] if s in per_site else 0,
                                   traffic=per_site[s]["traffic"] if s in per_site else 0)
                      for s in project.site_ids],         # every site listed, zeros included
            keywords=KeywordSummary(**{k: ks[k] for k in KeywordSummary.model_fields}) if ks else KeywordSummary(),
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
    pages = db.execute(text("""
        SELECT page_id, site_id, site_name, role, url, breadcrumb, confidence, is_primary,
               est_monthly_traffic AS traffic, ranking_keywords_count AS ranking_keywords
        FROM project_pages
        WHERE project_id = :project_id AND subcategory_id = :subcategory_id AND source = 'ai'
        ORDER BY role, is_primary DESC, est_monthly_traffic DESC NULLS LAST"""),
        {"project_id": project.id, "subcategory_id": subcategory_id}).mappings().all()
    return SubcategoryDetail(
        id=cat["id"], name=cat["name"],
        parent=SubcategoryRef(id=cat["parent_id"], name=cat["parent_name"]) if cat["parent_id"] else None,
        children=[SubcategoryRef(**c) for c in children],
        pages=[SubcategoryPage(**{**p, "confidence": float(p["confidence"]) if p["confidence"] is not None else None})
               for p in pages],
    )

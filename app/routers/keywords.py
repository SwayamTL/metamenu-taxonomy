"""Keywords with each site's position: the source of content gaps and unmapped queries."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import (
    LATEST_KEYWORD_STATS_CTE, PROJECT_TREE_CTE, SUBTREE_CTE, ProjectContext, ensure_subcategory_in_project,
    get_project,
)
from app.schemas import SubcategoryRef, KeywordPage, KeywordRow, Position

router = APIRouter(prefix="/projects/{project_id}/keywords", tags=["keywords"])

# One row per keyword in the project's subcategories (optionally one subcategory AND everything under it),
# latest snapshot.
BASE_SQL = PROJECT_TREE_CTE + ", " + SUBTREE_CTE + ", " + LATEST_KEYWORD_STATS_CTE + """,
scoped AS (
  SELECT DISTINCT ls.keyword_id, ls.as_of, ls.search_volume
  FROM subtree st
  JOIN keyword_subcategories m ON m.subcategory_id = st.id
  JOIN latest_stats ls ON ls.keyword_id = m.keyword_id
  WHERE CASE WHEN CAST(:subcategory_id AS bigint) IS NULL
             THEN st.ancestor_id = st.id                 -- whole project: each node once
             ELSE st.ancestor_id = :subcategory_id END
),
flagged AS (
  SELECT s.*,
         EXISTS (SELECT 1 FROM rankings r WHERE r.keyword_id = s.keyword_id AND r.as_of = s.as_of
                 AND r.site_id = ANY(:competitor_site_ids))
         AND NOT EXISTS (SELECT 1 FROM rankings r WHERE r.keyword_id = s.keyword_id AND r.as_of = s.as_of
                 AND r.site_id = :client_site_id) AS is_gap
  FROM scoped s
)
"""


@router.get("", response_model=KeywordPage)
def list_keywords(
    project: ProjectContext = Depends(get_project),
    db: Session = Depends(get_db),
    subcategory_id: Optional[int] = Query(None, description="Only keywords of this subcategory and the ones under it"),
    only_gaps: bool = Query(False, description="Only keywords a competitor ranks for and the client doesn't"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    """Keywords sorted by search volume (no-data last), with every project site's top-50 position."""
    if subcategory_id is not None:
        ensure_subcategory_in_project(db, project, subcategory_id)
    params = {"project_id": project.id, "subcategory_id": subcategory_id, "client_site_id": project.client_site_id,
              "competitor_site_ids": project.competitor_site_ids, "only_gaps": only_gaps,
              "limit": limit, "offset": offset}
    where = "WHERE (NOT :only_gaps OR is_gap)"

    total = db.execute(text(BASE_SQL + f"SELECT count(*) FROM flagged {where}"), params).scalar_one()
    rows = db.execute(text(BASE_SQL + f"""
        SELECT f.keyword_id, k.keyword, k.brand, f.search_volume, ks.serp_features, f.as_of, f.is_gap
        FROM flagged f JOIN keywords k ON k.id = f.keyword_id
        JOIN keyword_stats ks ON ks.keyword_id = f.keyword_id AND ks.as_of = f.as_of
        {where}
        ORDER BY f.search_volume DESC NULLS LAST, k.keyword
        LIMIT :limit OFFSET :offset"""), params).mappings().all()
    if not rows:
        return KeywordPage(total=total, items=[])

    ids = [r["keyword_id"] for r in rows]
    subcategories: dict[int, list[SubcategoryRef]] = {i: [] for i in ids}
    for r in db.execute(text("""
            SELECT m.keyword_id, c.id, c.name FROM keyword_subcategories m
            JOIN subcategories c ON c.id = m.subcategory_id WHERE m.keyword_id = ANY(:ids) ORDER BY c.name"""),
            {"ids": ids}).mappings():
        subcategories[r["keyword_id"]].append(SubcategoryRef(id=r["id"], name=r["name"]))

    positions: dict[tuple, list[Position]] = {}
    for r in db.execute(text("""
            SELECT keyword_id, as_of, site_id, position, page_type, title, display_url FROM rankings
            WHERE keyword_id = ANY(:ids) AND site_id = ANY(:site_ids) ORDER BY position"""),
            {"ids": ids, "site_ids": project.site_ids}).mappings():
        positions.setdefault((r["keyword_id"], r["as_of"]), []).append(Position(
            site_id=r["site_id"], position=r["position"], page_type=r["page_type"],
            title=r["title"], display_url=r["display_url"]))

    return KeywordPage(total=total, items=[
        KeywordRow(keyword_id=r["keyword_id"], keyword=r["keyword"], brand=r["brand"],
                   search_volume=r["search_volume"], serp_features=r["serp_features"],
                   as_of=r["as_of"], is_gap=r["is_gap"],
                   subcategories=subcategories[r["keyword_id"]],
                   positions=positions.get((r["keyword_id"], r["as_of"]), []))
        for r in rows])

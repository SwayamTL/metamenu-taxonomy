"""
Competitors screen: the client vs each competitor, built from data we already have.
Whole-site traffic and ranking pages come from site_stats (latest month per site, as on the Overview).
Traffic by page type needs data we don't have yet.
"""
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import LATEST_KEYWORD_STATS_CTE, PROJECT_TREE_CTE, ProjectContext, get_project
from app.schemas import SiteOut, SiteSummary

router = APIRouter(prefix="/projects/{project_id}/competitors", tags=["competitors"])

PAGES_SQL = """
SELECT site_id, count(DISTINCT page_id) AS mapped_pages, count(DISTINCT subcategory_id) AS subcategories_covered,
       coalesce(sum(est_monthly_traffic), 0) AS page_traffic
FROM project_pages
WHERE project_id = :project_id AND source = 'ai' AND is_primary
GROUP BY site_id
"""

RANKINGS_SQL = PROJECT_TREE_CTE + ", " + LATEST_KEYWORD_STATS_CTE + """,
scoped AS (
  SELECT DISTINCT ls.keyword_id, ls.as_of
  FROM tree t JOIN keyword_subcategories m ON m.subcategory_id = t.id
  JOIN latest_stats ls ON ls.keyword_id = m.keyword_id
)
SELECT r.site_id,
       count(*)                                  AS keywords_top50,
       count(*) FILTER (WHERE r.position <= 10)  AS keywords_top10,
       round(avg(r.position), 1)                 AS avg_position
FROM scoped s JOIN rankings r ON r.keyword_id = s.keyword_id AND r.as_of = s.as_of
WHERE r.site_id = ANY(:site_ids)
GROUP BY r.site_id
"""


# Each project site's newest site_stats month.
SITE_STATS_SQL = """
SELECT DISTINCT ON (site_id) site_id, month, total_traffic, organic_traffic, ranking_pages
FROM site_stats WHERE site_id = ANY(:site_ids)
ORDER BY site_id, month DESC
"""


@router.get("", response_model=list[SiteSummary])
def compare_sites(project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """One row per site (client first): mapped pages, their traffic, and keyword positions."""
    params = {"project_id": project.id, "site_ids": project.site_ids}
    pages = {r["site_id"]: r for r in db.execute(text(PAGES_SQL), params).mappings()}
    ranks = {r["site_id"]: r for r in db.execute(text(RANKINGS_SQL), params).mappings()}
    stats = {r["site_id"]: r for r in db.execute(text(SITE_STATS_SQL), params).mappings()}
    sites = {r["id"]: r for r in db.execute(
        text("SELECT id, domain_name, name FROM sites WHERE id = ANY(:site_ids)"), params).mappings()}

    out = []
    for site_id in project.site_ids:
        p, k = pages.get(site_id, {}), ranks.get(site_id, {})
        out.append(SiteSummary(
            site=SiteOut(**sites[site_id]),
            role="client" if site_id == project.client_site_id else "competitor",
            mapped_pages=p.get("mapped_pages", 0), subcategories_covered=p.get("subcategories_covered", 0),
            page_traffic=p.get("page_traffic", 0),
            keywords_top50=k.get("keywords_top50", 0), keywords_top10=k.get("keywords_top10", 0),
            avg_position=float(k["avg_position"]) if k.get("avg_position") is not None else None,
            stats_month=stats[site_id]["month"] if site_id in stats else None,
            total_traffic=stats[site_id]["total_traffic"] if site_id in stats else None,
            organic_traffic=stats[site_id]["organic_traffic"] if site_id in stats else None,
            ranking_pages=stats[site_id]["ranking_pages"] if site_id in stats else None,
        ))
    return out

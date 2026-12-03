"""
Overview screen: a whole site's monthly traffic and keyword counts, from site_stats
(DataForSEO Labs historical_rank_overview). Defaults to the project's client; ?site_id= shows a competitor.

The response follows the frontend's mock (design/apps/web/src/mocks/overview.ts): the same KPI tiles in the
same order, the organic/paid split, parallel month/organic/paid arrays for the chart, and callouts.
Numbers are raw; the frontend formats them. KPIs with no data source yet come back with value = None,
so the tile can show "–" until that data is loaded. Picking a tile charts its `history` (one value per
month of `traffic.months`); KPIs without monthly data have history = None.
"""
import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import ProjectContext, get_project
from app.schemas import Change, Kpi, Overview, OverviewCallout, SiteOut, TrafficSeries, TrafficSplit

router = APIRouter(prefix="/projects/{project_id}/overview", tags=["overview"])

STATS_SQL = """
SELECT month, source, organic_keywords, organic_traffic, paid_keywords, paid_traffic
FROM site_stats WHERE site_id = :site_id
ORDER BY month DESC LIMIT :n
"""

# A change smaller than this (in percent) shows as flat.
FLAT_BELOW = 0.05
# Callout when organic keywords are this far (percent) below the same month last year.
KEYWORD_DROP_ALERT = 20.0


def month_minus(m: datetime.date, months: int) -> datetime.date:
    i = m.year * 12 + m.month - 1 - months
    return datetime.date(i // 12, i % 12 + 1, 1)


def change(now: Optional[float], then: Optional[float], then_month: datetime.date) -> Optional[Change]:
    if now is None or not then:
        return None
    pct = round((now - then) / then * 100, 1)
    direction = "flat" if abs(pct) < FLAT_BELOW else "up" if pct > 0 else "down"
    return Change(percent=pct, direction=direction, compared_to=then_month)


def compact(n: float) -> str:
    """Short number for callout text (the frontend formats KPI values itself)."""
    for size, suffix in ((1e9, "B"), (1e6, "M"), (1e3, "K")):
        if abs(n) >= size:
            return f"{n / size:.1f}".rstrip("0").rstrip(".") + suffix
    return f"{n:,.0f}"


@router.get("", response_model=Overview)
def overview(
    project: ProjectContext = Depends(get_project),
    db: Session = Depends(get_db),
    site_id: Optional[int] = Query(None, description="One of the project's sites. Default: the client."),
    months: int = Query(24, ge=1, le=60, description="Months of chart history (the frontend slices 6M/1Y/2Y)."),
):
    site_id = site_id or project.client_site_id
    if site_id not in project.site_ids:
        raise HTTPException(status_code=404, detail=f"Site {site_id} is not in project {project.id}")
    site = db.execute(text("SELECT id, domain_name, name FROM sites WHERE id = :id"), {"id": site_id}).mappings().one()

    # Fetch a year more than the chart needs, so the oldest chart month still has a year-ago comparison.
    rows = db.execute(text(STATS_SQL), {"site_id": site_id, "n": months + 12}).mappings().all()
    if not rows:
        raise HTTPException(status_code=404, detail=f"No site_stats for {site['domain_name']} yet "
                                                    f"(fetch with scripts/site_history.py, load with app.loaders.site_stats)")
    by_month = {r["month"]: r for r in rows}
    latest = rows[0]
    month = latest["month"]
    year_ago_month = month_minus(month, 12)
    year_ago = by_month.get(year_ago_month)

    def yoy(field):
        return change(latest[field], year_ago[field] if year_ago else None, year_ago_month)

    # The chart's months, oldest first. Each KPI with monthly data carries one value per month.
    chart = sorted(rows[:months], key=lambda r: r["month"])

    def history(field):
        return [r[field] for r in chart]

    total = latest["organic_traffic"] + latest["paid_traffic"]
    total_year_ago = year_ago["organic_traffic"] + year_ago["paid_traffic"] if year_ago else None
    # The site's category pages in this project: pages labelled with a node of the project's tree.
    category_pages = db.execute(text("""
        SELECT count(DISTINCT page_id) FROM project_pages
        WHERE project_id = :project_id AND site_id = :id AND source = 'ai' AND is_primary"""),
        {"project_id": project.id, "id": site_id}).scalar()

    kpis = [
        Kpi(key="total_traffic", label="Total traffic", info="Monthly organic and paid traffic",
            value=total, change=change(total, total_year_ago, year_ago_month), split=True,
            history=[r["organic_traffic"] + r["paid_traffic"] for r in chart]),
        Kpi(key="authority_score", label="Authority score",
            info="Strength of your backlink profile on a 0 to 100 scale", value=None),
        Kpi(key="ranking_pages", label="Ranking pages",
            info="Pages that rank and earn organic traffic in the US", value=None),
        Kpi(key="category_pages", label="Category pages",
            info="Category and subcategory pages mapped to this project's categories", value=category_pages or None),
        Kpi(key="organic_keywords", label="Organic keywords", info="Keywords you rank for in the top 100",
            value=latest["organic_keywords"], change=yoy("organic_keywords"), history=history("organic_keywords")),
        Kpi(key="paid_keywords", label="Paid keywords", info="Keywords you bid on in paid search",
            value=latest["paid_keywords"], change=yoy("paid_keywords"), history=history("paid_keywords")),
        Kpi(key="backlinks", label="Backlinks", info="Links to your site from other sites", value=None),
        Kpi(key="referring_domains", label="Referring domains", info="Sites that link to you", value=None),
    ]

    split = None
    if total:
        organic_pct = round(latest["organic_traffic"] / total * 100, 1)
        split = TrafficSplit(organic=organic_pct, paid=round(100 - organic_pct, 1))

    traffic = TrafficSeries(months=[r["month"] for r in chart],
                            organic=[r["organic_traffic"] for r in chart],
                            paid=[r["paid_traffic"] for r in chart])

    return Overview(site=SiteOut(**site),
                    role="client" if site_id == project.client_site_id else "competitor",
                    month=month, source=latest["source"], kpis=kpis, traffic_split=split,
                    traffic=traffic, callouts=callouts(latest, year_ago))


def callouts(latest, year_ago) -> list[OverviewCallout]:
    """Changes worth a warning, in the design's wording. Only rules site_stats can back up."""
    out = []
    # 1. Organic keywords well below the same month last year (year over year, so the holiday peak
    #    in December doesn't make every later month look like a drop).
    if year_ago and year_ago["organic_keywords"]:
        drop = (year_ago["organic_keywords"] - latest["organic_keywords"]) / year_ago["organic_keywords"] * 100
        if drop >= KEYWORD_DROP_ALERT:
            out.append(OverviewCallout(
                key="organic_keywords_drop",
                text=f"Organic keywords fell from {compact(year_ago['organic_keywords'])} to "
                     f"{compact(latest['organic_keywords'])} since {year_ago['month']:%B %Y}.",
                action="View keywords"))
    # 2. Keywords and traffic moving in opposite directions year over year.
    if year_ago and year_ago["organic_keywords"] and year_ago["organic_traffic"]:
        kw = (latest["organic_keywords"] - year_ago["organic_keywords"]) / year_ago["organic_keywords"] * 100
        tr = (latest["organic_traffic"] - year_ago["organic_traffic"]) / year_ago["organic_traffic"] * 100
        if (kw < 0) != (tr < 0) and abs(kw) >= 1 and abs(tr) >= 1:
            out.append(OverviewCallout(
                key="keywords_vs_traffic",
                text=f"Organic keywords are {'down' if kw < 0 else 'up'} {abs(kw):.1f}% while organic traffic is "
                     f"{'down' if tr < 0 else 'up'} {abs(tr):.1f}% compared with {year_ago['month']:%B %Y}.",
                action="View keywords"))
    return out

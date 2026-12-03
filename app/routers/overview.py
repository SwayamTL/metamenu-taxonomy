"""
Overview screen: a whole site's monthly numbers, from site_stats. Defaults to the project's client; ?site_id=
shows a competitor. Two sources fill site_stats (one per row): the team's site sheet (Ahrefs: total traffic,
Domain Rating, keywords, backlinks, referring domains, ranking and category pages; the Baby build) and DataForSEO
Labs historical_rank_overview (organic/paid traffic and keywords; the Kitchen build).

The response follows the design's Overview board: the same KPI tiles in the same order, % change on the tiles
the board shows one on (traffic and keywords, year over year), parallel month/total/organic/paid arrays for the
chart, and callouts. Numbers are raw; the frontend formats them. A KPI the source doesn't give comes back with
value = None ("–" on the tile). Picking a tile charts its `history` (one value per month of `traffic.months`);
history = None when any chart month lacks the number.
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
SELECT month, source, total_traffic, organic_traffic, paid_traffic, domain_rating, ranking_pages, category_pages,
       organic_keywords, paid_keywords, backlinks, referring_domains
FROM site_stats WHERE site_id = :site_id
ORDER BY month DESC LIMIT :n
"""

# A change smaller than this (in percent) shows as flat.
FLAT_BELOW = 0.05
# Callout when organic keywords are this far (percent) below the same month last year.
KEYWORD_DROP_ALERT = 10.0
# Callout when referring domains are this far (percent) below the same month last year.
REFERRING_DROP_ALERT = 5.0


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
                                                    f"(load the site sheet with app.loaders.site_sheet)")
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
        values = [r[field] for r in chart]
        return None if any(v is None for v in values) else values

    # The organic/paid split, when the source gives it for every chart month (DataForSEO; not the site sheet).
    organic, paid = history("organic_traffic"), history("paid_traffic")
    has_split = organic is not None and paid is not None and latest["total_traffic"] > 0

    # Category pages: the source's site-wide count when it has one (the site sheet), else the site's pages
    # labelled with a node of the project's tree (no history).
    category_pages = latest["category_pages"]
    category_info = "Category and subcategory pages we found in your site tree"
    category_history = history("category_pages")
    if category_pages is None:
        category_info = "Category and subcategory pages mapped to this project's categories"
        category_pages = db.execute(text("""
            SELECT count(DISTINCT page_id) FROM project_pages
            WHERE project_id = :project_id AND site_id = :id AND source = 'ai' AND is_primary"""),
            {"project_id": project.id, "id": site_id}).scalar() or None

    kpis = [
        Kpi(key="total_traffic", label="Total traffic", info="Monthly organic and paid traffic",
            value=latest["total_traffic"], change=yoy("total_traffic"), split=has_split,
            history=history("total_traffic")),
        Kpi(key="authority_score", label="Authority score",
            info="Ahrefs Domain Rating: the strength of your backlink profile on a 0 to 100 scale",
            value=latest["domain_rating"], history=history("domain_rating"), change_unit="points"),
        Kpi(key="ranking_pages", label="Ranking pages",
            info="Pages that rank and earn organic traffic in the US",
            value=latest["ranking_pages"], history=history("ranking_pages")),
        Kpi(key="category_pages", label="Category pages", info=category_info,
            value=category_pages, history=category_history),
        Kpi(key="organic_keywords", label="Organic keywords", info="Keywords you rank for in the top 100",
            value=latest["organic_keywords"], change=yoy("organic_keywords"), history=history("organic_keywords")),
        Kpi(key="paid_keywords", label="Paid keywords", info="Keywords you bid on in paid search",
            value=latest["paid_keywords"], change=yoy("paid_keywords"), history=history("paid_keywords")),
        Kpi(key="backlinks", label="Backlinks", info="Links to your site from other sites",
            value=latest["backlinks"], history=history("backlinks")),
        Kpi(key="referring_domains", label="Referring domains", info="Sites that link to you",
            value=latest["referring_domains"], history=history("referring_domains")),
    ]

    split = None
    if has_split:
        organic_pct = round(latest["organic_traffic"] / latest["total_traffic"] * 100, 1)
        split = TrafficSplit(organic=organic_pct, paid=round(100 - organic_pct, 1))

    traffic = TrafficSeries(months=[r["month"] for r in chart], total=[r["total_traffic"] for r in chart],
                            organic=organic if has_split else None, paid=paid if has_split else None)

    return Overview(site=SiteOut(**site),
                    role="client" if site_id == project.client_site_id else "competitor",
                    month=month, source=latest["source"], kpis=kpis, traffic_split=split,
                    traffic=traffic, callouts=callouts(latest, year_ago))


def callouts(latest, year_ago) -> list[OverviewCallout]:
    """Changes worth a warning, in the design's wording. Year over year, so the holiday peak in December
    doesn't make every later month look like a drop. Only rules site_stats can back up."""
    out: list[OverviewCallout] = []
    if not year_ago:
        return out

    def pct(field):
        then, now = year_ago[field], latest[field]
        return None if not then or now is None else (now - then) / then * 100

    since = f"{year_ago['month']:%B %Y}"
    # 1. Referring domains well below last year.
    rd = pct("referring_domains")
    if rd is not None and -rd >= REFERRING_DROP_ALERT:
        out.append(OverviewCallout(
            key="referring_domains_drop",
            text=f"Referring domains fell from {compact(year_ago['referring_domains'])} to "
                 f"{compact(latest['referring_domains'])} since {since}.",
            action="View referring domains"))
    # 2. Organic keywords well below last year.
    kw = pct("organic_keywords")
    if kw is not None and -kw >= KEYWORD_DROP_ALERT:
        out.append(OverviewCallout(
            key="organic_keywords_drop",
            text=f"Organic keywords fell from {compact(year_ago['organic_keywords'])} to "
                 f"{compact(latest['organic_keywords'])} since {since}.",
            action="View keywords"))
    # 3. Keywords and traffic moving in opposite directions (organic traffic when the source splits it).
    field, name = (("organic_traffic", "organic traffic") if latest["organic_traffic"] is not None
                   else ("total_traffic", "traffic"))
    tr = pct(field)
    if kw is not None and tr is not None and (kw < 0) != (tr < 0) and abs(kw) >= 1 and abs(tr) >= 1:
        out.append(OverviewCallout(
            key="keywords_vs_traffic",
            text=f"Organic keywords are {'down' if kw < 0 else 'up'} {abs(kw):.1f}% while {name} is "
                 f"{'down' if tr < 0 else 'up'} {abs(tr):.1f}% compared with {since}.",
            action="View keywords"))
    return out

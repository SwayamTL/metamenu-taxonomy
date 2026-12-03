"""
Pydantic models: the SHAPE of what the API sends and accepts.
They are not the database tables. A response often joins several tables,
and never exposes columns a screen doesn't need.
"""
import datetime
from typing import Any, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field


class SiteOut(BaseModel):
    id: int
    domain_name: str
    name: str


class SubcategoryRef(BaseModel):
    id: int
    name: str
    display_name: Optional[str] = None   # what the client's site calls it; set where screens show the tree


# Where a tree node stands against the client's own site menu:
#   same  = the client has this page in the same place
#   moved = the client has the page, but under another parent (we moved it, e.g. an accessory under its appliance)
#   added = proposed by us (source ai / human): not on the client's site
SitePlacement = Literal["same", "moved", "added"]

# Where a node came from: scraped from the client's own site, or proposed by an AI system / a person.
SubcategorySource = Literal["client_site", "ai", "human"]


class ProjectOut(BaseModel):
    id: int
    name: str
    client: SiteOut
    competitors: list[SiteOut]
    root_subcategory: SubcategoryRef


# ---------------------------------------------------------------- subcategories

class SiteCoverage(BaseModel):
    """One site's pages in one subcategory (AI primary labels) and their latest traffic."""
    site_id: int
    role: Literal["client", "competitor"]
    pages: int
    traffic: int
    ranking_keywords: int            # keywords those pages rank for (any position), summed over the pages


class KeywordSummary(BaseModel):
    keywords: int = 0
    search_volume: int = 0           # sum over keywords that have volume data
    client_ranked: int = 0           # keywords where the client is in the top 50
    gap_keywords: int = 0            # a competitor is in the top 50, the client isn't
    gap_volume: int = 0
    client_best_position: Optional[int] = None   # client's best position over these keywords (None = not in top 50)


Role = Literal["client", "competitor"]
RecType = Literal["content_gap", "structure", "page_fix", "proposed_subcategory"]
ActionType = Literal["new_page", "structure", "page_fix"]
PlanStatus = Literal["todo", "in_progress", "done"]

# The four buckets of the Categories screen. None = nobody has a page and nobody ranks.
RankingStatus = Literal["performing", "potential", "not-ranking", "gap"]


class SubcategoryNode(BaseModel):
    """One tree node. coverage and keywords are ROLLED UP over the node and everything under it. status is
    rolled up only for a menu group (no pages or keywords of its own); a product type is judged on its own
    main page and keywords (app/routers/subcategories.py, _statuses)."""
    id: int
    parent_id: Optional[int]
    name: str                        # internal name (stable key)
    display_name: str                # what to show: the client's own label, or name when it has none
    source: SubcategorySource        # client_site = one of the client's own types; ai / human = our proposal
    placement: SitePlacement
    url: Optional[str]               # the client's own menu page for this node; None = no menu page
    level: int                       # 0 = the project's root
    child_count: int                 # direct children; 0 = leaf (the sidebar shows no expander)
    client_has_page: bool
    status: Optional[RankingStatus]
    coverage: list[SiteCoverage]
    keywords: KeywordSummary


class SubcategoryPage(BaseModel):
    subcategory: SubcategoryRef      # the node the page is labelled with: this one or one under it
    page_id: int
    site_id: int
    site_name: str
    role: Role
    url: str
    breadcrumb: list[str]
    confidence: Optional[float]
    is_primary: bool
    traffic: Optional[int]
    ranking_keywords: Optional[int]


class SitePositions(BaseModel):
    """One site's Google positions over this subcategory's keywords (latest snapshot)."""
    site_id: int
    role: Literal["client", "competitor"]
    keywords_ranked: int             # keywords where the site is in the top 50
    avg_position: Optional[float]    # over the ranked keywords only; None = ranks for none


class SubcategoryDetail(BaseModel):
    """One node. status, keywords, positions and pages cover the node AND everything under it."""
    id: int
    name: str
    display_name: str
    source: SubcategorySource
    placement: SitePlacement
    url: Optional[str]               # the client's own menu page for this node, if it has one
    parent: Optional[SubcategoryRef]
    children: list[SubcategoryRef]
    status: Optional[RankingStatus]
    keywords: KeywordSummary
    positions: list[SitePositions]   # every project site, client first
    pages: list[SubcategoryPage]


class PageRowCell(BaseModel):
    """One site's page for one row. page_id None = the site has no page labelled with this subcategory."""
    site_id: int
    page_id: Optional[int]
    url: Optional[str]
    traffic: Optional[int]           # est. monthly organic traffic; None = no traffic data for the page
    ranking_keywords: Optional[int]  # keywords the page ranks for (any position); None = no data
    pages: int                       # how many of the site's pages are labelled with this subcategory


class PageRow(BaseModel):
    """One row of the Subcategory screen's page-level table: a subcategory in the subtree (one topic),
    with each site's main page for it. Only nodes with their own labelled pages or keywords get a row,
    so no page is counted twice; rows that fall in no bucket (status None) are left out."""
    subcategory: SubcategoryRef
    status: RankingStatus            # which tab the row goes in
    page_type: Literal["collection"] # we only crawl category pages today; product/blog rows come later
    main_keyword: Optional[str]      # the node's top generic keyword by search volume
    main_keyword_volume: Optional[int]
    cells: list[PageRowCell]         # every project site, client first


# ---------------------------------------------------------------- keywords

class Position(BaseModel):
    site_id: int
    position: int
    page_type: Optional[str]
    title: Optional[str]
    display_url: Optional[str]


class KeywordRow(BaseModel):
    keyword_id: int
    keyword: str
    brand: Optional[str]
    search_volume: Optional[int]     # None = no data from the provider
    serp_features: list[str]         # ai_overview, popular_products… (empty = plain organic results)
    as_of: datetime.date
    subcategories: list[SubcategoryRef]
    positions: list[Position]        # only sites in the top 50; a missing site = not ranking
    is_gap: bool                     # a competitor ranks, the client doesn't


class KeywordPage(BaseModel):
    total: int
    items: list[KeywordRow]


# ---------------------------------------------------------------- overview

class Change(BaseModel):
    """Change vs the same month a year earlier. The frontend formats it (formatDelta)."""
    percent: float                   # 8.8 means +8.8%
    direction: Literal["up", "down", "flat"]
    compared_to: datetime.date       # the month it is compared with


class Kpi(BaseModel):
    """One stat tile. `value` is a raw number (format with formatCompact / formatNumber); None = no data yet."""
    key: str
    label: str
    info: str
    value: Optional[Union[int, float]]
    change: Optional[Change] = None
    split: bool = False              # show the organic/paid SplitBar under this tile
    # One value per month of Overview.traffic.months (oldest first), for the chart when this tile is
    # picked. None = no monthly history for this metric yet (the frontend says so instead of drawing).
    history: Optional[list[Union[int, float]]] = None


class TrafficSplit(BaseModel):
    organic: float                   # percent of total traffic, latest month
    paid: float


class TrafficSeries(BaseModel):
    """Parallel arrays, oldest month first: months[i] goes with organic[i] and paid[i]. Raw visits, not thousands."""
    months: list[datetime.date]      # first day of each month
    organic: list[int]
    paid: list[int]


class OverviewCallout(BaseModel):
    key: str
    text: str
    action: str


class Overview(BaseModel):
    site: SiteOut
    role: Literal["client", "competitor"]
    month: datetime.date             # latest month in the data; KPIs describe this month
    source: str
    kpis: list[Kpi]
    traffic_split: Optional[TrafficSplit]
    traffic: TrafficSeries
    callouts: list[OverviewCallout]


# ---------------------------------------------------------------- competitors

class SiteSummary(BaseModel):
    site: SiteOut
    role: Literal["client", "competitor"]
    mapped_pages: int                # pages labelled to a project subcategory (AI primary)
    subcategories_covered: int
    page_traffic: int                # sum of those pages' latest est. monthly traffic
    keywords_top50: int
    keywords_top10: int
    avg_position: Optional[float]
    # Whole-site numbers from site_stats, latest month. None = no site_stats loaded for the site yet.
    stats_month: Optional[datetime.date] = None
    organic_traffic: Optional[int] = None
    # Pages that rank and earn organic traffic. Not loaded yet (needs DataForSEO's domain overview).
    ranking_pages: Optional[int] = None


# ---------------------------------------------------------------- recommendations + plan

class RecommendationOut(BaseModel):
    id: int
    rec_type: RecType
    action_type: ActionType
    subcategory: SubcategoryRef
    page_id: Optional[int]
    proposed_name: Optional[str]
    title: str
    evidence: Optional[str]
    score: Optional[int]
    source: str
    status: str
    details: dict[str, Any]
    in_plan: bool
    run_id: Optional[int]


class PlanItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    action_type: ActionType
    subcategory_id: int
    proposed_name: Optional[str]
    page_id: Optional[int]
    recommendation_id: Optional[int]
    recommendation: str
    evidence: Optional[str]
    status: PlanStatus
    owner: Optional[str]
    source: str
    created_at: datetime.datetime
    updated_at: datetime.datetime


class PlanItemCreate(BaseModel):
    """Either point at a recommendation (everything is copied from it), or describe the item yourself."""
    recommendation_id: Optional[int] = None
    action_type: Optional[ActionType] = None
    subcategory_id: Optional[int] = None
    proposed_name: Optional[str] = None
    page_id: Optional[int] = None
    recommendation: Optional[str] = Field(None, description="What to do, in words")
    evidence: Optional[str] = None
    owner: Optional[str] = None


class PlanItemUpdate(BaseModel):
    status: Optional[PlanStatus] = None
    owner: Optional[str] = None
    recommendation: Optional[str] = None
    evidence: Optional[str] = None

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
    pages: int                       # URLs, filter variants (brand, size, color...) included
    collections: int                 # retailer collections: a collection and its filter variants count once
    ranking_pages: int               # URLs that earn organic traffic (latest snapshot > 0 visits a month)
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
    """One tree node. coverage, keywords and status are ROLLED UP over the node and everything under it, so the
    status agrees with the numbers shown beside it (app/routers/subcategories.py, _statuses)."""
    id: int
    parent_id: Optional[int]
    name: str                        # internal name (stable key)
    display_name: str                # what to show: the client's own label, or name when it has none
    source: SubcategorySource        # client_site = one of the client's own types; ai / human = our proposal
    placement: SitePlacement
    url: Optional[str]               # the client's own page for this node; None = no (unfiltered) page
    code: Optional[str]              # the taxonomy's node id ("BP.02.01"); None for trees without codes
    product_type_id: Optional[str]   # set on product types (leaves) only: "BP-0012"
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
    confidence: Optional[float]      # the labeller's confidence; None = it gave none
    is_primary: bool
    is_filtered: Optional[bool]      # a filter variant (brand, size...) of a collection; None = unknown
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
    url: Optional[str]               # the client's own page for this node, if it has one
    code: Optional[str]
    product_type_id: Optional[str]
    parent: Optional[SubcategoryRef]
    children: list[SubcategoryRef]
    status: Optional[RankingStatus]
    keywords: KeywordSummary
    positions: list[SitePositions]   # every project site, client first
    pages: list[SubcategoryPage]


class PageRowCell(BaseModel):
    """One site's page for one row. page_id None = the site has no page for this row's topic."""
    site_id: int
    page_id: Optional[int]           # the site's best page for the row: unfiltered first, then the most traffic
    url: Optional[str]
    traffic: Optional[int]           # that page's est. monthly organic traffic; None = no traffic data for it
    ranking_keywords: Optional[int]  # keywords that page ranks for (any position); None = no data
    is_filtered: Optional[bool]      # that page is a filtered view of a collection (a brand, size… filter URL),
                                     # not a page of its own: the "Filter" tag in the cell
    pages: int                       # how many of the site's pages are in this row (that one included)
    row_traffic: Optional[int]       # all those pages' traffic together; None = no traffic data for any


class PageTopic(BaseModel):
    """What a topic row is about inside its node (app/topics.py)."""
    key: str                         # what the sites' pages were matched on ("pamper", "size 5", "overnight")
    label: str                       # "Pampers", "Size 5", "Overnight"
    facet_type: Optional[str]        # brand, size, age_stage, feature_claim, type…; None = a page of its own


class PageRow(BaseModel):
    """One row of the Subcategory screen's page-level table. Each node in the subtree with pages or keywords of
    its own gets a row for itself (topic None: its collection page) and one per topic inside it that some site
    earns traffic with (a brand, a size, a type). Every page of the node is in exactly one row, so no page counts
    twice; rows that fall in no bucket (status None) are left out."""
    key: str                         # "<node id>" for the node's own row, "<node id>:<topic key>" for a topic
    subcategory: SubcategoryRef      # the node the row's pages are labelled with
    title: str                       # the node's name, or "<topic label> <node name>" ("Pampers Disposable Diapers")
    topic: Optional[PageTopic]       # None = the node's own row
    status: RankingStatus            # which tab the row goes in, judged on its cells
    main_keyword: Optional[str]      # the node's top generic keyword by search volume (own row); otherwise, and
                                     # with no keyword data, the top keyword of the client's (else a competitor's) page
    main_keyword_volume: Optional[int]  # None when it comes from a page (no volume data)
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
    change: Optional[Change] = None  # shown on the tile; only where the design shows one
    # True on Total traffic when the source splits it: the tile shows the organic/paid SplitBar and the chart
    # draws Overview.traffic.organic and .paid. Otherwise the chart draws `history` as one line.
    split: bool = False
    # How the chart states the change over the range: "percent" (+8.8% since …) or "points" (+2 pts since …,
    # for 0-100 scores).
    change_unit: Literal["percent", "points"] = "percent"
    # One value per month of Overview.traffic.months (oldest first), for the chart when this tile is
    # picked. None = no monthly history for this metric yet (the frontend says so instead of drawing).
    history: Optional[list[Union[int, float]]] = None


class TrafficSplit(BaseModel):
    organic: float                   # percent of total traffic, latest month
    paid: float


class TrafficSeries(BaseModel):
    """Parallel arrays, oldest month first: months[i] goes with total[i], organic[i] and paid[i]. Raw visits.
    organic and paid are None when the source has no organic/paid split for every month (the site sheet)."""
    months: list[datetime.date]      # first day of each month
    total: list[int]
    organic: Optional[list[int]]
    paid: Optional[list[int]]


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
    # Whole-site numbers from site_stats, latest month (as on the Overview). None = no site_stats for the site
    # yet, or its source doesn't give that number (the site sheet has no organic/paid split; DataForSEO has
    # no ranking pages).
    stats_month: Optional[datetime.date] = None
    total_traffic: Optional[int] = None
    organic_traffic: Optional[int] = None
    ranking_pages: Optional[int] = None   # pages that rank and earn organic traffic


# ---------------------------------------------------------------- proposals

# proposed  = an open proposal, not in the action plan
# accepted  = in the action plan (a plan item on the node); derived, never stored
# dismissed = someone dismissed it: it is out of the project tree until restored
ProposalState = Literal["proposed", "accepted", "dismissed"]


class ProposalSite(BaseModel):
    """One site's pages for a proposed subcategory (the pages filed under it, primary labels)."""
    site_id: int
    role: Literal["client", "competitor"]
    pages: int
    collections: int
    traffic: int
    main_url: Optional[str]          # the site's main page for it: unfiltered first, then the most traffic
    top_keyword: Optional[str]       # that page's top keyword (SEMrush)


class ProposalOut(BaseModel):
    """A subcategory we propose: a product type the taxonomy lacks that a competitor has pages for.
    Accept it by adding `recommendation_id` to the action plan; dismiss or restore it with the endpoints."""
    id: int                          # the proposed node (a subcategory with source ai / human)
    name: str
    parent: SubcategoryRef
    state: ProposalState
    created_at: datetime.datetime
    dismissed_at: Optional[datetime.datetime]
    recommendation_id: Optional[int] # the current proposed_subcategory recommendation, if any
    title: Optional[str]             # "Create a category page for ..."
    evidence: Optional[str]          # "Walmart ranks with 4 pages, 108 visits a month. ..."
    score: Optional[int]             # the top competitor's traffic at the last rules run
    plan_item_id: Optional[int]
    sites: list[ProposalSite]        # every project site, client first


class ProposalAccept(BaseModel):
    """Optional wording for the plan item; defaults come from the proposal's recommendation."""
    recommendation: Optional[str] = None
    evidence: Optional[str] = None
    owner: Optional[str] = None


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


# Schema markup card (Subcategory screen, "Page audit and schema" tab): which schema.org types each site's page for a
# node carries in its JSON-LD, read from the raw scrape (app/routers/schema_markup.py).
#   present / missing : seen on the page, or inferred from the site's other fully loaded pages of the same kind (basis)
#   unknown           : the page's JSON-LD wasn't read and the site's other pages don't settle it
#   no_page           : the site has no page for the node
SchemaStatus = Literal["present", "missing", "unknown", "no_page"]
SchemaType = Literal["CollectionPage", "ItemList", "FAQPage", "BreadcrumbList"]


class SchemaPage(BaseModel):
    """The page judged for one site: the client's node page (subcategories.url), a competitor's main page for the node."""
    site_id: int
    role: Literal["client", "competitor"]
    page_id: Optional[int]
    url: Optional[str]
    scrape_status: Optional[str]
    checked: bool                  # the page's JSON-LD was read (it rendered fully when scraped)


class SchemaTypeStatus(BaseModel):
    site_id: int
    status: SchemaStatus
    # page = seen on the page itself; site = the page wasn't read, so judged on the site's other fully loaded pages
    # of the same kind (filtered or not): reference_with_type of reference_pages have it. None for unknown / no_page.
    basis: Optional[Literal["page", "site"]]
    reference_pages: Optional[int] = None
    reference_with_type: Optional[int] = None


class SchemaTypeRow(BaseModel):
    name: SchemaType
    purpose: str
    priority: Literal["High", "Medium"]
    statuses: list[SchemaTypeStatus]   # one per project site, client first


class SchemaAudit(BaseModel):
    subcategory_id: int
    pages: list[SchemaPage]            # one per project site, client first
    types: list[SchemaTypeRow]

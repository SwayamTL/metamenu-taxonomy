"""
Pydantic models: the SHAPE of what the API sends and accepts.
They are not the database tables. A response often joins several tables,
and never exposes columns a screen doesn't need.
"""
import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class SiteOut(BaseModel):
    id: int
    domain_name: str
    name: str


class SubcategoryRef(BaseModel):
    id: int
    name: str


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


class KeywordSummary(BaseModel):
    keywords: int = 0
    search_volume: int = 0           # sum over keywords that have volume data
    client_ranked: int = 0           # keywords where the client is in the top 50
    gap_keywords: int = 0            # a competitor is in the top 50, the client isn't
    gap_volume: int = 0


class SubcategoryNode(BaseModel):
    id: int
    parent_id: Optional[int]
    name: str
    level: int                       # 0 = the project's root
    client_has_page: bool
    coverage: list[SiteCoverage]
    keywords: KeywordSummary


class SubcategoryPage(BaseModel):
    page_id: int
    site_id: int
    site_name: str
    role: str
    url: str
    breadcrumb: list[str]
    confidence: Optional[float]
    is_primary: bool
    traffic: Optional[int]
    ranking_keywords: Optional[int]


class SubcategoryDetail(BaseModel):
    id: int
    name: str
    parent: Optional[SubcategoryRef]
    children: list[SubcategoryRef]
    pages: list[SubcategoryPage]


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
    as_of: datetime.date
    subcategories: list[SubcategoryRef]
    positions: list[Position]        # only sites in the top 50; a missing site = not ranking
    is_gap: bool                     # a competitor ranks, the client doesn't


class KeywordPage(BaseModel):
    total: int
    items: list[KeywordRow]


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


# ---------------------------------------------------------------- recommendations + plan

class RecommendationOut(BaseModel):
    id: int
    rec_type: str
    action_type: str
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
    action_type: str
    subcategory_id: int
    proposed_name: Optional[str]
    page_id: Optional[int]
    recommendation_id: Optional[int]
    recommendation: str
    evidence: Optional[str]
    status: str
    owner: Optional[str]
    source: str
    created_at: datetime.datetime
    updated_at: datetime.datetime


class PlanItemCreate(BaseModel):
    """Either point at a recommendation (everything is copied from it), or describe the item yourself."""
    recommendation_id: Optional[int] = None
    action_type: Optional[Literal["new_page", "structure", "page_fix"]] = None
    subcategory_id: Optional[int] = None
    proposed_name: Optional[str] = None
    page_id: Optional[int] = None
    recommendation: Optional[str] = Field(None, description="What to do, in words")
    evidence: Optional[str] = None
    owner: Optional[str] = None


class PlanItemUpdate(BaseModel):
    status: Optional[Literal["todo", "in_progress", "done"]] = None
    owner: Optional[str] = None
    recommendation: Optional[str] = None
    evidence: Optional[str] = None

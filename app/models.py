"""
SQLAlchemy models: a Python mirror of the tables in migrations/sql/.

The SQL files are what built the database. These models exist so that
  1. the API can query with SQLAlchemy, and
  2. `alembic revision --autogenerate` can compare models to the database for FUTURE changes.

Rules of thumb
  * Changing a table? Change the model AND write an Alembic revision (autogenerate, then read it).
  * Triggers, views and generated-column tricks are NOT here; they live in the SQL
    (migrations/sql/) and must be changed with hand-written op.execute(...) revisions.
  * Constraint names follow Postgres' own defaults (see NAMING) so autogenerate stays quiet.

Layers (see docs/DESIGN.md for the full picture)
  raw, per site      : Site, Page, PageStats, PageFacet, Keyword, KeywordStats, Ranking, SiteStats
  taxonomy + labels  : Subcategory, PageSubcategory, PageMapping, PageTypeLabel, keyword_subcategories
  per project        : Project, ProjectCompetitor, Run, Recommendation, PlanItem
"""
import datetime
import decimal
from typing import Any, Optional

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, Column, Computed, Date, DateTime, ForeignKey,
    ForeignKeyConstraint, Identity, Index, Integer, MetaData, Numeric, SmallInteger, Table,
    Text, UniqueConstraint, text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

NAMING = {
    "pk": "%(table_name)s_pkey",
    "fk": "%(table_name)s_%(column_0_N_name)s_fkey",
    "uq": "%(table_name)s_%(column_0_N_name)s_key",
    "ix": "idx_%(table_name)s_%(column_0_N_name)s",
}

NOW = text("now()")
EMPTY_TEXT_ARRAY = text("'{}'::text[]")


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING)


def id_column() -> Mapped[int]:
    """Surrogate key: BIGINT GENERATED ALWAYS AS IDENTITY."""
    return mapped_column(BigInteger, Identity(always=True), primary_key=True)


def created_at_column() -> Mapped[datetime.datetime]:
    return mapped_column(DateTime(timezone=True), nullable=False, server_default=NOW)


# ============================================================ raw layer (per site)

class Site(Base):
    """A website we analyse: the client or a competitor. domain_name is the natural key."""
    __tablename__ = "sites"

    id: Mapped[int] = id_column()
    domain_name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = created_at_column()


class Page(Base):
    """One crawled URL (mostly category pages). Facts scraped from the HTML."""
    __tablename__ = "pages"
    __table_args__ = (
        CheckConstraint("fetch_status IN ('ok', 'failed')", name="pages_fetch_status_check"),
        Index("idx_pages_site_id", "site_id"),
        Index("idx_pages_site_collection", "site_id", "collection_key"),
    )

    id: Mapped[int] = id_column()
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    final_url: Mapped[Optional[str]] = mapped_column(Text)
    external_id: Mapped[Optional[str]] = mapped_column(Text)
    fetch_status: Mapped[str] = mapped_column(Text, nullable=False)
    http_status: Mapped[Optional[int]] = mapped_column(Integer)
    fetch_error: Mapped[Optional[str]] = mapped_column(Text)
    fetched_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime(timezone=True))
    meta_title: Mapped[Optional[str]] = mapped_column(Text)
    meta_description: Mapped[Optional[str]] = mapped_column(Text)
    meta_keywords: Mapped[Optional[str]] = mapped_column(Text)
    h1: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    h2: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    canonical_url: Mapped[Optional[str]] = mapped_column(Text)
    is_self_canonical: Mapped[Optional[bool]] = mapped_column(Boolean)
    robots_meta: Mapped[Optional[str]] = mapped_column(Text)
    is_noindex: Mapped[Optional[bool]] = mapped_column(Boolean)
    breadcrumb: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    depth: Mapped[Optional[int]] = mapped_column(Integer, Computed("cardinality(breadcrumb)", persisted=True))
    # From the Baby mapping pipeline (NULL for older crawls).
    # collection_key: the retailer collection the URL belongs to (the mapper's unit_id). A collection's base page
    # and its filter variants (brand, size, color...) share it: to a shopper they are one page.
    collection_key: Mapped[Optional[str]] = mapped_column(Text)
    # Merchandising type: category_page, category_hub, deals, curated_shop, brand_shop, gifts_registry, ...
    page_type: Mapped[Optional[str]] = mapped_column(Text)
    is_filtered: Mapped[Optional[bool]] = mapped_column(Boolean)       # a filter variant of its collection
    filter_type: Mapped[Optional[str]] = mapped_column(Text)           # first filter: brand, size, color... (none = NULL)
    filter_value: Mapped[Optional[str]] = mapped_column(Text)
    products_on_page: Mapped[Optional[int]] = mapped_column(Integer)
    total_results: Mapped[Optional[int]] = mapped_column(Integer)      # assortment size the page reports
    has_jsonld: Mapped[Optional[bool]] = mapped_column(Boolean)        # superseded by jsonld_types (see below)
    # From the raw scrape (python -m app.loaders.raw_scrape). scrape_status: the scraper's status (ok, ok_no_jsonld =
    # Target served a shell without JSON-LD, ok_lang_es-US, no_grid, no_page_content, failed).
    # jsonld_types: the schema.org @types in the page's JSON-LD; NULL = not checked (the page didn't render fully),
    # '{}' = checked, none found.
    scrape_status: Mapped[Optional[str]] = mapped_column(Text)
    jsonld_types: Mapped[Optional[list[str]]] = mapped_column(ARRAY(Text))
    created_at: Mapped[datetime.datetime] = created_at_column()
    updated_at: Mapped[datetime.datetime] = created_at_column()


class PageFacet(Base):
    """One facet of a page (brand: Graco, size: Size 6, age_stage: Newborn...), as the mapper read it."""
    __tablename__ = "page_facets"
    __table_args__ = (
        Index("idx_page_facets_type_value", "facet_type", "value"),
    )

    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"), primary_key=True)
    facet_type: Mapped[str] = mapped_column(Text, primary_key=True)
    value: Mapped[str] = mapped_column(Text, primary_key=True)
    source: Mapped[str] = mapped_column(Text, nullable=False)          # filter / heading / filter:jev ...


class PageMapping(Base):
    """The mapper's verdict on one page (every page, excluded and review ones included) and its reasoning.
    The label itself is in page_subcategories; this keeps what the label can't hold."""
    __tablename__ = "page_mappings"
    __table_args__ = (
        CheckConstraint("status IN ('mapped', 'excluded', 'review')", name="page_mappings_status_check"),
    )

    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"), primary_key=True)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    # single_type / parent_collection / multi_category / division_hub / out_of_scope / mixed_divisions / unknown
    scope: Mapped[str] = mapped_column(Text, nullable=False)
    method: Mapped[Optional[str]] = mapped_column(Text)                # jev, code:exact+jev, override:manual ...
    reason: Mapped[Optional[str]] = mapped_column(Text)
    flags: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    candidates: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    spans_categories: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    proposed_term: Mapped[Optional[str]] = mapped_column(Text)         # a product type the taxonomy lacks
    taxonomy_version: Mapped[Optional[str]] = mapped_column(Text)
    rules_version: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime.datetime] = created_at_column()


class PageStats(Base):
    """A dated snapshot of a page's search performance (DataForSEO)."""
    __tablename__ = "page_stats"
    __table_args__ = (
        UniqueConstraint("page_id", "as_of"),
        CheckConstraint("est_monthly_traffic >= 0", name="page_stats_est_monthly_traffic_check"),
        CheckConstraint("ranking_keywords_count >= 0", name="page_stats_ranking_keywords_count_check"),
    )

    id: Mapped[int] = id_column()
    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"), nullable=False)
    as_of: Mapped[datetime.date] = mapped_column(Date, nullable=False)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    ranks_in_google: Mapped[bool] = mapped_column(Boolean, nullable=False)
    est_monthly_traffic: Mapped[int] = mapped_column(Integer, nullable=False)
    ranking_keywords_count: Mapped[int] = mapped_column(Integer, nullable=False)
    # Position buckets (DataForSEO). NULL = the source doesn't give them (SEMrush), which is not "no rankings".
    pos_1: Mapped[Optional[int]] = mapped_column(Integer, server_default=text("0"))
    pos_2_3: Mapped[Optional[int]] = mapped_column(Integer, server_default=text("0"))
    pos_4_10: Mapped[Optional[int]] = mapped_column(Integer, server_default=text("0"))
    pos_11_100: Mapped[Optional[int]] = mapped_column(Integer, server_default=text("0"))
    # SEMrush extras (NULL for DataForSEO rows).
    top_keyword: Mapped[Optional[str]] = mapped_column(Text)            # the keyword bringing the most traffic
    traffic_change: Mapped[Optional[int]] = mapped_column(Integer)
    traffic_pct_of_site: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(9, 6))
    intents: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)    # {"commercial": 12, "transactional": 3, ...}
    llm_prompts: Mapped[Optional[int]] = mapped_column(Integer)         # AI-assistant prompts the page is cited for
    answer_engines: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)
    created_at: Mapped[datetime.datetime] = created_at_column()


class Keyword(Base):
    """One search term, stored lower-case and trimmed."""
    __tablename__ = "keywords"
    __table_args__ = (
        CheckConstraint("keyword = lower(btrim(keyword)) AND keyword <> ''", name="keywords_keyword_check"),
    )

    id: Mapped[int] = id_column()
    keyword: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    brand: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime.datetime] = created_at_column()


class KeywordStats(Base):
    """Volume for a keyword on a date. A row also means 'we ran the SERP check that day'."""
    __tablename__ = "keyword_stats"
    __table_args__ = (
        CheckConstraint("search_volume > 0", name="keyword_stats_search_volume_check"),
    )

    keyword_id: Mapped[int] = mapped_column(ForeignKey("keywords.id", ondelete="CASCADE"), primary_key=True)
    as_of: Mapped[datetime.date] = mapped_column(Date, primary_key=True)
    search_volume: Mapped[Optional[int]] = mapped_column(Integer)  # NULL = no data
    serp_features: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default=EMPTY_TEXT_ARRAY)


class Ranking(Base):
    """A site's BEST organic position for a keyword on a date. No row = not in the top 50."""
    __tablename__ = "rankings"
    __table_args__ = (
        ForeignKeyConstraint(["keyword_id", "as_of"], ["keyword_stats.keyword_id", "keyword_stats.as_of"],
                             ondelete="CASCADE"),
        CheckConstraint('"position" BETWEEN 1 AND 100', name="rankings_position_check"),
        CheckConstraint("page_type IN ('category', 'landing', 'search', 'product', 'content')",
                        name="rankings_page_type_check"),
        CheckConstraint("results_in_top50 >= 1", name="rankings_results_in_top50_check"),
        Index("idx_rankings_site", "site_id", "as_of"),
    )

    keyword_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), primary_key=True)
    as_of: Mapped[datetime.date] = mapped_column(Date, primary_key=True)
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    page_type: Mapped[Optional[str]] = mapped_column(Text)
    display_url: Mapped[Optional[str]] = mapped_column(Text)
    title: Mapped[Optional[str]] = mapped_column(Text)
    results_in_top50: Mapped[int] = mapped_column(SmallInteger, nullable=False)


class SiteStats(Base):
    """One month of a whole site's Google US performance. Feeds the Overview chart and KPIs.
    One source per row: each loader replaces whole rows, so a row never mixes two tools. NULL = the source
    doesn't give that number (never 0). Sources: DataForSEO Labs historical_rank_overview (app.loaders.site_stats:
    organic/paid split and position buckets) and the team's site sheet (app.loaders.site_sheet, Ahrefs: total
    traffic, Domain Rating, backlinks, referring domains, ranking and category pages)."""
    __tablename__ = "site_stats"
    __table_args__ = (
        CheckConstraint("EXTRACT(day FROM month) = 1", name="site_stats_month_check"),
        CheckConstraint("organic_keywords >= 0 AND organic_traffic >= 0 AND paid_keywords >= 0 AND paid_traffic >= 0"
                        " AND total_traffic >= 0 AND backlinks >= 0 AND referring_domains >= 0"
                        " AND ranking_pages >= 0 AND category_pages >= 0",
                        name="site_stats_non_negative_check"),
        CheckConstraint("domain_rating BETWEEN 0 AND 100", name="site_stats_domain_rating_check"),
    )

    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id", ondelete="CASCADE"), primary_key=True)
    month: Mapped[datetime.date] = mapped_column(Date, primary_key=True)  # first day of the month
    source: Mapped[str] = mapped_column(Text, nullable=False)
    total_traffic: Mapped[int] = mapped_column(BigInteger, nullable=False)  # organic + paid when split
    organic_keywords: Mapped[int] = mapped_column(Integer, nullable=False)
    organic_traffic: Mapped[Optional[int]] = mapped_column(BigInteger)
    organic_traffic_cost: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(14, 2))
    organic_pos_1: Mapped[Optional[int]] = mapped_column(Integer)
    organic_pos_2_3: Mapped[Optional[int]] = mapped_column(Integer)
    organic_pos_4_10: Mapped[Optional[int]] = mapped_column(Integer)
    organic_pos_11_100: Mapped[Optional[int]] = mapped_column(Integer)
    paid_keywords: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    paid_traffic: Mapped[Optional[int]] = mapped_column(BigInteger)
    paid_traffic_cost: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(14, 2))
    domain_rating: Mapped[Optional[int]] = mapped_column(SmallInteger)       # Ahrefs Domain Rating, 0-100
    backlinks: Mapped[Optional[int]] = mapped_column(BigInteger)
    referring_domains: Mapped[Optional[int]] = mapped_column(Integer)
    ranking_pages: Mapped[Optional[int]] = mapped_column(Integer)            # pages that earn organic traffic
    category_pages: Mapped[Optional[int]] = mapped_column(Integer)           # site-wide, the source's count
    created_at: Mapped[datetime.datetime] = created_at_column()


# ============================================================ taxonomy + labels

class Subcategory(Base):
    """A node in a client's product-type tree (adjacency list: parent_id NULL = root)."""
    __tablename__ = "subcategories"
    __table_args__ = (
        UniqueConstraint("site_id", "parent_id", "name", name="subcategories_site_parent_name_key",
                         postgresql_nulls_not_distinct=True),
        CheckConstraint("source IN ('client_site', 'ai', 'human')", name="subcategories_source_check"),
        UniqueConstraint("site_id", "code", name="subcategories_site_id_code_key"),
        CheckConstraint("dismissed_at IS NULL OR source <> 'client_site'", name="subcategories_only_proposals_dismissed"),
    )

    id: Mapped[int] = id_column()
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), nullable=False)
    parent_id: Mapped[Optional[int]] = mapped_column(ForeignKey("subcategories.id"))
    # Where the node came from: client_site = scraped from the client's own site (its product-type list or menu);
    # ai / human = proposed by us, not on the client's site. The sidebar's "Show content gaps" switch hides these.
    source: Mapped[str] = mapped_column(Text, nullable=False, server_default="client_site")
    name: Mapped[str] = mapped_column(Text, nullable=False)       # internal key: loaders look nodes up by it
    # What the client's own site calls the node ("Espresso Machines" for our "Espresso Makers").
    # NULL = same as name. The frontend shows this.
    display_name: Mapped[Optional[str]] = mapped_column(Text)
    # The client's own menu page for the node. NULL = no menu page (a type from the client's product-type
    # list that has no page in its menu, or a node we proposed; `source` says which).
    url: Mapped[Optional[str]] = mapped_column(Text, unique=True)
    # Stable key from the taxonomy file ("BP.02.01"), unique per site; loaders match on it when present.
    code: Mapped[Optional[str]] = mapped_column(Text)
    # Leaf product-type id ("BP-0012"). Set only on leaves: a node with one is a product type, the rest are groups.
    product_type_id: Mapped[Optional[str]] = mapped_column(Text)
    # A node we proposed (source ai / human) that someone dismissed. NULL = open. Dismissed nodes leave the
    # project tree everywhere and their pages go back to the parent; restoring clears it. Never on client nodes.
    dismissed_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime.datetime] = created_at_column()


class PageSubcategory(Base):
    """Which subcategory a page is about. One row per (page, subcategory, who said so)."""
    __tablename__ = "page_subcategories"
    __table_args__ = (
        UniqueConstraint("page_id", "subcategory_id", "source"),
        CheckConstraint("grade BETWEEN 1 AND 3", name="page_subcategories_grade_check"),
        CheckConstraint("confidence BETWEEN 0 AND 1", name="page_subcategories_confidence_check"),
        CheckConstraint("source IN ('golden', 'ai', 'human')", name="page_subcategories_source_check"),
        CheckConstraint("source <> 'golden' OR grade IS NOT NULL", name="page_subcategories_golden_has_grade"),
        Index("idx_page_subcategories_subcategory_id", "subcategory_id"),
        Index("uq_page_subcategories_one_primary", "page_id", "source", unique=True, postgresql_where=text("is_primary")),
    )

    id: Mapped[int] = id_column()
    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"), nullable=False)
    subcategory_id: Mapped[int] = mapped_column(ForeignKey("subcategories.id"), nullable=False)
    grade: Mapped[Optional[int]] = mapped_column(SmallInteger)                 # golden: 1..3
    # ai: 0..1 when the labeller reports one. The Baby mapper has none for code and manual matches (NULL).
    confidence: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(4, 3))
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    source: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = created_at_column()


class PageTypeLabel(Base):
    """Is the page a brand page or a hub page? (structure rule only compares real category pages)"""
    __tablename__ = "page_type_labels"
    __table_args__ = (
        CheckConstraint("source IN ('golden', 'ai', 'human')", name="page_type_labels_source_check"),
        CheckConstraint("confidence BETWEEN 0 AND 1", name="page_type_labels_confidence_check"),
        CheckConstraint("source <> 'ai' OR confidence IS NOT NULL", name="ptl_ai_has_confidence"),
    )

    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"), primary_key=True)
    source: Mapped[str] = mapped_column(Text, primary_key=True)
    is_brand: Mapped[bool] = mapped_column(Boolean, nullable=False)
    is_hub: Mapped[bool] = mapped_column(Boolean, nullable=False)
    # Merchandising page (deals, seasonal, gifts, new arrivals, character / curated shops): not a category page.
    is_promo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    confidence: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(4, 3))
    created_at: Mapped[datetime.datetime] = created_at_column()


# Plain join table (no extra columns), so a Table rather than a class.
keyword_subcategories = Table(
    "keyword_subcategories", Base.metadata,
    Column("keyword_id", ForeignKey("keywords.id", ondelete="CASCADE"), primary_key=True),
    Column("subcategory_id", ForeignKey("subcategories.id"), primary_key=True),
    Index("idx_keyword_subcategories_subcategory", "subcategory_id"),
)


# ============================================================ per project

class Project(Base):
    """One client engagement: a client site + one branch of its taxonomy (+ competitors)."""
    __tablename__ = "projects"

    id: Mapped[int] = id_column()
    name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    client_site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), nullable=False)
    root_subcategory_id: Mapped[int] = mapped_column(ForeignKey("subcategories.id"), nullable=False)
    created_at: Mapped[datetime.datetime] = created_at_column()


class ProjectCompetitor(Base):
    """Which sites a project compares against. A trigger stops the client being its own competitor."""
    __tablename__ = "project_competitors"

    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True)
    competitor_site_id: Mapped[int] = mapped_column(ForeignKey("sites.id"), primary_key=True)
    created_at: Mapped[datetime.datetime] = created_at_column()


class Run(Base):
    """One execution of a recommendation generator. finished_at NULL = in progress or crashed."""
    __tablename__ = "runs"

    id: Mapped[int] = id_column()
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    generator: Mapped[str] = mapped_column(Text, nullable=False)
    started_at: Mapped[datetime.datetime] = created_at_column()
    finished_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime(timezone=True))
    notes: Mapped[Optional[str]] = mapped_column(Text)


class Recommendation(Base):
    """A suggestion, frozen per run (rule/ai) or added by a person (human, no run)."""
    __tablename__ = "recommendations"
    __table_args__ = (
        UniqueConstraint("run_id", "rec_type", "subcategory_id", "page_id", "proposed_name",
                         name="recommendations_identity", postgresql_nulls_not_distinct=True),
        CheckConstraint("rec_type IN ('content_gap', 'structure', 'page_fix', 'proposed_subcategory')",
                        name="recommendations_rec_type_check"),
        CheckConstraint("source IN ('rule', 'ai', 'human')", name="recommendations_source_check"),
        CheckConstraint("status IN ('suggested', 'pending_review', 'approved', 'rejected')",
                        name="recommendations_status_check"),
        CheckConstraint("(source = 'human') = (run_id IS NULL)", name="human_rows_have_no_run"),
        CheckConstraint("(source = 'human') = (status <> 'suggested')", name="review_states_are_human"),
        CheckConstraint("proposed_name IS NULL OR rec_type = 'proposed_subcategory'",
                        name="proposed_name_only_for_proposals"),
        Index("idx_recs_project_subcategory", "project_id", "subcategory_id"),
    )

    id: Mapped[int] = id_column()
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    run_id: Mapped[Optional[int]] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"))
    rec_type: Mapped[str] = mapped_column(Text, nullable=False)
    subcategory_id: Mapped[int] = mapped_column(ForeignKey("subcategories.id"), nullable=False)
    page_id: Mapped[Optional[int]] = mapped_column(ForeignKey("pages.id", ondelete="SET NULL"))
    proposed_name: Mapped[Optional[str]] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    evidence: Mapped[Optional[str]] = mapped_column(Text)
    score: Mapped[Optional[int]] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'suggested'"))
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime.datetime] = created_at_column()


class PlanItem(Base):
    """Something the client decided to do. The only table users edit directly."""
    __tablename__ = "plan_items"
    __table_args__ = (
        UniqueConstraint("project_id", "action_type", "subcategory_id", "proposed_name",
                         name="plan_items_no_duplicates", postgresql_nulls_not_distinct=True),
        CheckConstraint("action_type IN ('new_page', 'structure', 'page_fix')", name="plan_items_action_type_check"),
        CheckConstraint("status IN ('todo', 'in_progress', 'done')", name="plan_items_status_check"),
        CheckConstraint("source IN ('ai', 'human')", name="plan_items_source_check"),
        CheckConstraint("action_type <> 'new_page' OR page_id IS NULL", name="new_page_has_no_page"),
        CheckConstraint("proposed_name IS NULL OR action_type = 'new_page'", name="proposed_name_only_for_new_pages"),
    )

    id: Mapped[int] = id_column()
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    action_type: Mapped[str] = mapped_column(Text, nullable=False)
    subcategory_id: Mapped[int] = mapped_column(ForeignKey("subcategories.id"), nullable=False)
    proposed_name: Mapped[Optional[str]] = mapped_column(Text)
    page_id: Mapped[Optional[int]] = mapped_column(ForeignKey("pages.id", ondelete="SET NULL"))
    recommendation_id: Mapped[Optional[int]] = mapped_column(ForeignKey("recommendations.id", ondelete="SET NULL"))
    recommendation: Mapped[str] = mapped_column(Text, nullable=False)
    evidence: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'todo'"))
    owner: Mapped[Optional[str]] = mapped_column(Text)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = created_at_column()
    updated_at: Mapped[datetime.datetime] = created_at_column()


VIEWS = {"project_pages", "current_recommendations"}  # defined in SQL, read with text() queries

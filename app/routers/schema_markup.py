"""
Schema markup card (Subcategory screen, "Page audit and schema" tab): for one node, which of the four schema.org
types a category page should carry (CollectionPage, ItemList, FAQPage, BreadcrumbList) each site's page has.

Read from the raw scrape (pages.jsonld_types, app/loaders/raw_scrape.py). The page judged per site:
  client      : the node's own page, subcategories.url (an unfiltered page labelled with the node).
  competitors : the same choice on the competitor's pages (app/loaders/mappings.py NODE_URL_SQL): an unfiltered
                page primarily labelled with the node, multi-category pages last, matched by name first, then traffic.

Target often served the scraper a shell that doesn't render JSON-LD (scrape_status ok_no_jsonld), so many of its
pages weren't read. Their status is inferred from the same site's fully loaded pages of the same kind (filtered or
not), when those agree: at least REFERENCE_SHARE of them have the type (present) or lack it (missing), over at
least MIN_REFERENCE pages. Otherwise "unknown". The response says which (basis), so the screen can tell
"seen on the page" from "inferred".
"""
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.loaders.mappings import EXACT_METHOD
from app.routers.common import ProjectContext, ensure_subcategory_in_project, get_project
from app.schemas import SchemaAudit, SchemaPage, SchemaTypeRow, SchemaTypeStatus

router = APIRouter(prefix="/projects/{project_id}/subcategories", tags=["schema markup"])

# The types a category page should carry, in the card's order: (name, what it does, priority).
# FAQPage is Medium: Google shows FAQ rich results only for well-known government and health sites since 2023,
# so its value is AI answers and on-page help, not a search feature.
SCHEMA_TYPES = [
    ("CollectionPage", "Defines the page as a category page", "High"),
    ("ItemList", "Helps Google understand grouped products and their order", "High"),
    ("FAQPage", "Answers buying questions for AI answers and shoppers", "Medium"),
    ("BreadcrumbList", "Shows where the page sits in your site", "High"),
]
TYPE_NAMES = [t[0] for t in SCHEMA_TYPES]

MIN_REFERENCE = 10      # fewer fully loaded pages of the same kind than this: don't infer
REFERENCE_SHARE = 0.9   # this share of them must agree

CLIENT_PAGE_SQL = """
SELECT p.id AS page_id, p.site_id, p.url, p.scrape_status, p.jsonld_types, p.is_filtered
FROM subcategories c JOIN pages p ON p.url = c.url
WHERE c.id = :subcategory_id AND p.site_id = :client_site_id
"""

COMPETITOR_PAGES_SQL = """
SELECT DISTINCT ON (p.site_id) p.id AS page_id, p.site_id, p.url, p.scrape_status, p.jsonld_types, p.is_filtered
FROM page_subcategories m
JOIN pages p ON p.id = m.page_id
LEFT JOIN LATERAL (SELECT est_monthly_traffic FROM page_stats WHERE page_id = p.id
                   ORDER BY as_of DESC LIMIT 1) st ON true
LEFT JOIN page_mappings pm ON pm.page_id = p.id
WHERE m.source = 'ai' AND m.is_primary AND m.subcategory_id = :subcategory_id
  AND p.site_id = ANY(:competitor_site_ids) AND p.is_filtered IS NOT TRUE
ORDER BY p.site_id, pm.scope = 'multi_category', coalesce(pm.method ~ :exact, false) DESC,
         st.est_monthly_traffic DESC NULLS LAST, p.id
"""

# Per site and kind of page (filtered or not): how many pages' JSON-LD was read, and how many of them have each type.
REFERENCE_SQL = """
SELECT site_id, coalesce(is_filtered, false) AS filtered, count(*) AS checked,
       count(*) FILTER (WHERE 'CollectionPage' = ANY(jsonld_types)) AS "CollectionPage",
       count(*) FILTER (WHERE 'ItemList' = ANY(jsonld_types))       AS "ItemList",
       count(*) FILTER (WHERE 'FAQPage' = ANY(jsonld_types))        AS "FAQPage",
       count(*) FILTER (WHERE 'BreadcrumbList' = ANY(jsonld_types)) AS "BreadcrumbList"
FROM pages
WHERE site_id = ANY(:site_ids) AND jsonld_types IS NOT NULL
GROUP BY site_id, coalesce(is_filtered, false)
"""


def judge(schema_type: str, page: dict | None, reference: dict | None) -> dict:
    """One site's status for one type. page: the site's page for the node (None = no page), with jsonld_types None
    when it wasn't read. reference: that site's REFERENCE_SQL row for the page's kind (None = none read)."""
    if page is None:
        return {"status": "no_page", "basis": None}
    if page["jsonld_types"] is not None:
        return {"status": "present" if schema_type in page["jsonld_types"] else "missing", "basis": "page"}
    if reference and reference["checked"] >= MIN_REFERENCE:
        checked, with_type = reference["checked"], reference[schema_type]
        ref = {"basis": "site", "reference_pages": checked, "reference_with_type": with_type}
        if with_type >= REFERENCE_SHARE * checked:
            return {"status": "present", **ref}
        if checked - with_type >= REFERENCE_SHARE * checked:
            return {"status": "missing", **ref}
    return {"status": "unknown", "basis": None}


@router.get("/{subcategory_id}/schema", response_model=SchemaAudit)
def schema_audit(subcategory_id: int, project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """Which of CollectionPage, ItemList, FAQPage and BreadcrumbList each site's page for this node carries.
    Pages and statuses come one per project site, client first."""
    ensure_subcategory_in_project(db, project, subcategory_id)
    q = {"subcategory_id": subcategory_id, "client_site_id": project.client_site_id,
         "competitor_site_ids": project.competitor_site_ids, "exact": EXACT_METHOD}
    pages = {r["site_id"]: dict(r) for r in db.execute(text(CLIENT_PAGE_SQL), q).mappings()}
    pages |= {r["site_id"]: dict(r) for r in db.execute(text(COMPETITOR_PAGES_SQL), q).mappings()}
    reference = {(r["site_id"], r["filtered"]): r
                 for r in db.execute(text(REFERENCE_SQL), {"site_ids": project.site_ids}).mappings()}

    def role(site_id):
        return "client" if site_id == project.client_site_id else "competitor"

    def ref_for(site_id):
        page = pages.get(site_id)
        return reference.get((site_id, bool(page and page["is_filtered"])))

    return SchemaAudit(
        subcategory_id=subcategory_id,
        pages=[SchemaPage(site_id=s, role=role(s), page_id=pages[s]["page_id"] if s in pages else None,
                          url=pages[s]["url"] if s in pages else None,
                          scrape_status=pages[s]["scrape_status"] if s in pages else None,
                          checked=s in pages and pages[s]["jsonld_types"] is not None)
               for s in project.site_ids],
        types=[SchemaTypeRow(name=name, purpose=purpose, priority=priority,
                             statuses=[SchemaTypeStatus(site_id=s, **judge(name, pages.get(s), ref_for(s)))
                                       for s in project.site_ids])
               for name, purpose, priority in SCHEMA_TYPES],
    )

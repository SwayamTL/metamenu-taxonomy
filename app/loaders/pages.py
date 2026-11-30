"""
Load scraped page files (JSONL) into sites, pages and page_stats.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.pages bestbuy_pages_all.jsonl bestbuy.com "Best Buy"
    python -m app.loaders.pages target_pages_all.jsonl  target.com  "Target"

Safe to re-run: it upserts by URL (pages) and by (page, date) (page_stats),
so running it twice gives the same result instead of duplicates.
"""
import json
import sys

import psycopg

from app.config import settings

# Each retailer names its own page id field differently in the scrape.
EXTERNAL_ID_KEYS = ("category_id", "target_category_id")

UPSERT_SITE = """
    INSERT INTO sites (domain_name, name) VALUES (%s, %s)
    ON CONFLICT (domain_name) DO UPDATE SET name = EXCLUDED.name
    RETURNING id
"""

UPSERT_PAGE = """
    INSERT INTO pages (
        site_id, url, final_url, external_id,
        fetch_status, http_status, fetch_error, fetched_at,
        meta_title, meta_description, meta_keywords, h1, h2,
        canonical_url, is_self_canonical, robots_meta, is_noindex,
        breadcrumb
    ) VALUES (
        %(site_id)s, %(url)s, %(final_url)s, %(external_id)s,
        %(fetch_status)s, %(http_status)s, %(fetch_error)s, %(fetched_at)s,
        %(meta_title)s, %(meta_description)s, %(meta_keywords)s, %(h1)s, %(h2)s,
        %(canonical_url)s, %(is_self_canonical)s, %(robots_meta)s, %(is_noindex)s,
        %(breadcrumb)s
    )
    ON CONFLICT (url) DO UPDATE SET
        site_id = EXCLUDED.site_id, final_url = EXCLUDED.final_url, external_id = EXCLUDED.external_id,
        fetch_status = EXCLUDED.fetch_status, http_status = EXCLUDED.http_status,
        fetch_error = EXCLUDED.fetch_error, fetched_at = EXCLUDED.fetched_at,
        meta_title = EXCLUDED.meta_title, meta_description = EXCLUDED.meta_description,
        meta_keywords = EXCLUDED.meta_keywords, h1 = EXCLUDED.h1, h2 = EXCLUDED.h2,
        canonical_url = EXCLUDED.canonical_url, is_self_canonical = EXCLUDED.is_self_canonical,
        robots_meta = EXCLUDED.robots_meta, is_noindex = EXCLUDED.is_noindex,
        breadcrumb = EXCLUDED.breadcrumb, updated_at = now()
    RETURNING id
"""

UPSERT_STATS = """
    INSERT INTO page_stats (
        page_id, as_of, source, ranks_in_google, est_monthly_traffic, ranking_keywords_count,
        pos_1, pos_2_3, pos_4_10, pos_11_100
    ) VALUES (
        %(page_id)s, %(as_of)s, %(source)s, %(ranks_in_google)s, %(est_monthly_traffic)s,
        %(ranking_keywords_count)s, %(pos_1)s, %(pos_2_3)s, %(pos_4_10)s, %(pos_11_100)s
    )
    ON CONFLICT (page_id, as_of) DO UPDATE SET
        source = EXCLUDED.source, ranks_in_google = EXCLUDED.ranks_in_google,
        est_monthly_traffic = EXCLUDED.est_monthly_traffic,
        ranking_keywords_count = EXCLUDED.ranking_keywords_count,
        pos_1 = EXCLUDED.pos_1, pos_2_3 = EXCLUDED.pos_2_3,
        pos_4_10 = EXCLUDED.pos_4_10, pos_11_100 = EXCLUDED.pos_11_100
"""


def page_row(rec, site_id):
    """Turn one nested JSON record into a flat dict matching the pages table."""
    fetch, content, tax = rec["fetch"], rec["page_content"], rec["taxonomy"]
    external_id = next((rec[k] for k in EXTERNAL_ID_KEYS if k in rec), None)
    return {
        "site_id": site_id,
        "url": rec["page_url"],
        "final_url": fetch.get("final_url"),
        "external_id": external_id,
        "fetch_status": fetch["status"],
        "http_status": fetch.get("http_status"),
        "fetch_error": fetch.get("error"),
        "fetched_at": fetch.get("fetched_at"),
        "meta_title": content.get("meta_title"),
        "meta_description": content.get("meta_description"),
        "meta_keywords": content.get("meta_keywords"),
        "h1": content.get("h1") or [],
        "h2": content.get("h2") or [],
        "canonical_url": content.get("canonical_url"),
        "is_self_canonical": content.get("is_self_canonical"),
        "robots_meta": content.get("robots_meta"),
        "is_noindex": content.get("is_noindex"),
        "breadcrumb": tax.get("breadcrumb") or [],
    }


def stats_row(rec, page_id):
    """Turn search_performance into a flat dict matching page_stats.

    as_of = the date the page was fetched. DataForSEO doesn't give its own
    snapshot date here, so the crawl date is our best label for "which month".
    """
    sp = rec["search_performance"]
    kbp = sp["keywords_by_position"]
    return {
        "page_id": page_id,
        "as_of": rec["fetch"]["fetched_at"][:10],
        "source": sp["source"],
        "ranks_in_google": sp["ranks_in_google"],
        "est_monthly_traffic": sp["est_monthly_traffic"],
        "ranking_keywords_count": sp["ranking_keywords_count"],
        "pos_1": kbp["position_1"],
        "pos_2_3": kbp["positions_2_to_3"],
        "pos_4_10": kbp["positions_4_to_10"],
        "pos_11_100": kbp["positions_11_to_100"],
    }


def load(path, domain, name):
    dsn = settings.database_url
    pages = stats = 0
    # One transaction for the whole file: if any row fails, nothing is half-loaded.
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        site_id = cur.execute(UPSERT_SITE, (domain, name)).fetchone()[0]
        with open(path, encoding="utf-8") as f:
            for line_no, line in enumerate(f, 1):
                if not line.strip():
                    continue
                rec = json.loads(line)
                try:
                    page_id = cur.execute(UPSERT_PAGE, page_row(rec, site_id)).fetchone()[0]
                    pages += 1
                    if rec["fetch"].get("fetched_at"):
                        cur.execute(UPSERT_STATS, stats_row(rec, page_id))
                        stats += 1
                except Exception as e:
                    raise RuntimeError(f"{path} line {line_no} ({rec.get('page_url')}): {e}") from e
    print(f"{name}: {pages} pages, {stats} page_stats rows loaded (site_id={site_id})")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    load(*sys.argv[1:])

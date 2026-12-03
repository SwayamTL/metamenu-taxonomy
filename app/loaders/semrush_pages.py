"""
Load one retailer's fact_pages.csv (Baby mapping pipeline: scrape + SEMrush) into sites, pages and page_stats.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.semrush_pages "../New Data (Baby Category)/baby_category_mappings/output_target/fact_pages.csv"  target.com  "Target"
    python -m app.loaders.semrush_pages "../New Data (Baby Category)/baby_category_mappings/output_walmart/fact_pages.csv" walmart.com "Walmart"

What goes where
  pages      : url, h1 (one item), breadcrumb (split on " > "), meta_title, fetch_status (failed / ok, from page_status),
               has_jsonld (page_status ok = yes, ok_no_jsonld = no, otherwise unknown), collection_key (unit_id),
               is_filtered, filter_type ('none' = NULL), filter_value, products_on_page, total_results.
               The file has no meta description, h2, canonical or robots: those stay empty.
  page_stats : one row per page for snapshot_date, source 'semrush': traffic -> est_monthly_traffic,
               keywords -> ranking_keywords_count, top_keyword, traffic_change, traffic_pct_of_site,
               intents (traffic by intent), llm_prompts, answer_engines. Position buckets stay NULL (SEMrush has none).
Labels, page types and facets come from the mapping JSONL (python -m app.loaders.mappings), which is newer.

The whole file is checked first (every row's URL on the given domain, numbers parse, one snapshot date);
nothing is written if a row is bad. Re-runnable: upserts by URL and by (page, date).
"""
import csv
import sys
from urllib.parse import urlparse

import psycopg
from psycopg.types.json import Jsonb

from app.config import settings

INTENTS = ("commercial", "transactional", "informational", "navigational")

UPSERT_SITE = """
    INSERT INTO sites (domain_name, name) VALUES (%s, %s)
    ON CONFLICT (domain_name) DO UPDATE SET name = EXCLUDED.name
    RETURNING id
"""

UPSERT_PAGE = """
    INSERT INTO pages (site_id, url, fetch_status, meta_title, h1, breadcrumb, collection_key, is_filtered,
                       filter_type, filter_value, products_on_page, total_results, has_jsonld)
    VALUES (%(site_id)s, %(url)s, %(fetch_status)s, %(meta_title)s, %(h1)s, %(breadcrumb)s, %(collection_key)s,
            %(is_filtered)s, %(filter_type)s, %(filter_value)s, %(products_on_page)s, %(total_results)s, %(has_jsonld)s)
    ON CONFLICT (url) DO UPDATE SET
        site_id = EXCLUDED.site_id, fetch_status = EXCLUDED.fetch_status, meta_title = EXCLUDED.meta_title,
        h1 = EXCLUDED.h1, breadcrumb = EXCLUDED.breadcrumb, collection_key = EXCLUDED.collection_key,
        is_filtered = EXCLUDED.is_filtered, filter_type = EXCLUDED.filter_type, filter_value = EXCLUDED.filter_value,
        products_on_page = EXCLUDED.products_on_page, total_results = EXCLUDED.total_results,
        has_jsonld = EXCLUDED.has_jsonld, updated_at = now()
    RETURNING id
"""

UPSERT_STATS = """
    INSERT INTO page_stats (page_id, as_of, source, ranks_in_google, est_monthly_traffic, ranking_keywords_count,
                            pos_1, pos_2_3, pos_4_10, pos_11_100, top_keyword, traffic_change, traffic_pct_of_site,
                            intents, llm_prompts, answer_engines)
    VALUES (%(page_id)s, %(as_of)s, 'semrush', %(ranks_in_google)s, %(traffic)s, %(keywords)s,
            NULL, NULL, NULL, NULL, %(top_keyword)s, %(traffic_change)s, %(traffic_pct_of_site)s,
            %(intents)s, %(llm_prompts)s, %(answer_engines)s)
    ON CONFLICT (page_id, as_of) DO UPDATE SET
        source = EXCLUDED.source, ranks_in_google = EXCLUDED.ranks_in_google,
        est_monthly_traffic = EXCLUDED.est_monthly_traffic, ranking_keywords_count = EXCLUDED.ranking_keywords_count,
        pos_1 = NULL, pos_2_3 = NULL, pos_4_10 = NULL, pos_11_100 = NULL,
        top_keyword = EXCLUDED.top_keyword, traffic_change = EXCLUDED.traffic_change,
        traffic_pct_of_site = EXCLUDED.traffic_pct_of_site, intents = EXCLUDED.intents,
        llm_prompts = EXCLUDED.llm_prompts, answer_engines = EXCLUDED.answer_engines
"""


def _int(v, field):
    """'' -> None; '12' or '12.0' -> 12. Raises ValueError on anything else."""
    v = (v or "").strip()
    if v == "":
        return None
    f = float(v)
    if f != int(f):
        raise ValueError(f"{field}: {v!r} is not a whole number")
    return int(f)


def _bool(v):
    return {"True": True, "False": False}.get((v or "").strip())


def _text(v):
    v = (v or "").strip()
    return v or None


def parse(r, domain):
    """One CSV row -> (page fields, stats fields). Raises ValueError with a readable message."""
    url = r["url"].strip()
    host = urlparse(url).netloc.lower()
    if not (host == domain or host.endswith("." + domain)):
        raise ValueError(f"URL {url!r} is not on {domain}")
    status = (r.get("page_status") or "").strip()
    traffic = float(r["traffic"] or 0)
    keywords = _int(r["keywords"], "keywords")
    if traffic < 0 or (keywords or 0) < 0:
        raise ValueError("negative traffic or keywords")
    intents = {k: _int(r.get(f"traffic_{k}"), f"traffic_{k}") for k in INTENTS}
    page = {
        "url": url,
        "fetch_status": "failed" if status == "failed" else "ok",
        "has_jsonld": True if status == "ok" else False if status == "ok_no_jsonld" else None,
        "meta_title": _text(r.get("meta_title")),
        "h1": [h] if (h := _text(r.get("h1"))) else [],
        "breadcrumb": [p.strip() for p in r["breadcrumb"].split(" > ") if p.strip()] if r.get("breadcrumb") else [],
        "collection_key": _text(r.get("unit_id")),
        "is_filtered": _bool(r.get("is_filtered")),
        "filter_type": None if (ft := _text(r.get("filter_type"))) in (None, "none") else ft,
        "filter_value": _text(r.get("filter_value")),
        "products_on_page": _int(r.get("products_on_page"), "products_on_page"),
        "total_results": _int(r.get("total_results"), "total_results"),
    }
    stats = {
        "as_of": r["snapshot_date"].strip(),
        "ranks_in_google": _bool(r.get("in_semrush")) is not False,
        "traffic": int(round(traffic)),
        "keywords": keywords or 0,
        "top_keyword": _text(r.get("top_keyword")),
        "traffic_change": _int(r.get("traffic_change"), "traffic_change"),
        "traffic_pct_of_site": float(r["traffic_pct_of_site"]) if _text(r.get("traffic_pct_of_site")) else None,
        "intents": Jsonb(intents) if any(v for v in intents.values()) else None,
        "llm_prompts": _int(r.get("llm_prompts"), "llm_prompts"),
        "answer_engines": [e.strip() for e in (r.get("answer_engines") or "").split(",") if e.strip()],
    }
    return page, stats


def read(path, domain):
    csv.field_size_limit(10**9)
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        sys.exit(f"{path}: no rows")
    parsed, problems, seen = [], [], set()
    for n, r in enumerate(rows, 2):
        try:
            page, stats = parse(r, domain)
        except (ValueError, KeyError) as e:
            problems.append(f"line {n}: {e}")
            continue
        if page["url"] in seen:
            problems.append(f"line {n}: {page['url']} appears twice")
        seen.add(page["url"])
        parsed.append((page, stats))
    dates = {s["as_of"] for _p, s in parsed}
    if len(dates) > 1:
        problems.append(f"expected one snapshot_date, found {sorted(dates)}")
    if problems:
        sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))
    return parsed


def load(path, domain, name):
    rows = read(path, domain)
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:   # one transaction
        site_id = cur.execute(UPSERT_SITE, (domain, name)).fetchone()[0]
        for page, stats in rows:
            page_id = cur.execute(UPSERT_PAGE, {**page, "site_id": site_id}).fetchone()[0]
            cur.execute(UPSERT_STATS, {**stats, "page_id": page_id})
    traffic = sum(s["traffic"] for _p, s in rows)
    print(f"{domain}: {len(rows)} pages, {traffic:,} visits a month (SEMrush, {rows[0][1]['as_of']})")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    load(*sys.argv[1:4])

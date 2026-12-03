"""
Load the raw page scrape (Scraping/parser.py output) into pages.scrape_status and pages.jsonld_types.

Usage:
    python -m app.loaders.raw_scrape \
        "../New Data (Baby Category)/raw_scraped_data/results_target.jsonl" \
        "../New Data (Baby Category)/raw_scraped_data/results_target_resume_20261203.jsonl" \
        "../New Data (Baby Category)/raw_scraped_data/results_walmart.jsonl" \
        "../New Data (Baby Category)/raw_scraped_data/results_walmart_resume_20261203.jsonl"

Files are read in the order given: a later row for the same URL wins (a resume file re-fetches what failed), unless it
failed and the earlier one didn't. Every URL must already be in pages (the semrush_pages loader owns pages).

What goes where
  pages.scrape_status : the scraper's status: ok, ok_no_jsonld, ok_lang_es-US, no_grid, no_page_content, failed.
  pages.jsonld_types  : the schema.org @types in the page's JSON-LD (CollectionPage, ItemList, FAQPage,
                        BreadcrumbList...), de-duplicated, in page order.
                        NULL when the scrape couldn't see the JSON-LD: Target often serves a shell that doesn't render
                        it (status ok_no_jsonld: "no JSON-LD" there means "not checked", not "none"), and failed
                        fetches. '{}' = the full page was read and has none.
The scrape's other fields (titles, products, child collections) are not loaded yet: docs/SCHEMA_MARKUP_PLAN.md.

Every file is checked first (JSON, url, status); nothing is written if a row is bad. Re-runnable.
"""
import json
import sys

import psycopg

from app.config import settings

STATUSES = {"ok", "ok_no_jsonld", "no_grid", "no_page_content", "failed", "degraded"}
SEP = "|"


def known_status(status: str) -> bool:
    return status in STATUSES or status.startswith("ok_lang_")


def jsonld_types(rec: dict) -> list[str] | None:
    """The page's @types, or None when the scrape couldn't see its JSON-LD.
    A full page is one the scraper read whole: status ok (Target and Walmart) or ok_lang_* (Walmart in Spanish).
    Types found on any page count, whatever its status."""
    types = list(dict.fromkeys(t.strip() for t in (rec.get("jsonld_types") or "").split(SEP) if t.strip()))
    if types:
        return types
    status = rec["status"]
    return [] if status == "ok" or status.startswith("ok_lang_") else None


def wins(new: dict, old: dict | None) -> bool:
    """Does a later row for the same URL replace the earlier one? Yes, unless it failed and the earlier didn't."""
    return old is None or not (new["status"] == "failed" and old["status"] != "failed")


def read(paths: list[str]) -> dict[str, dict]:
    """url -> the winning row, over all files in order. Exits with every problem if any row is bad."""
    rows, problems = {}, []
    for path in paths:
        with open(path, encoding="utf-8") as f:
            for n, line in enumerate(f, 1):
                if not line.strip():
                    continue
                try:
                    rec = json.loads(line)
                except ValueError as e:
                    problems.append(f"{path} line {n}: not JSON ({e})")
                    continue
                url, status = (rec.get("url") or "").strip(), (rec.get("status") or "").strip()
                if not url or not known_status(status):
                    problems.append(f"{path} line {n}: needs a url and a known status, got {url!r} / {status!r}")
                    continue
                rec = {**rec, "url": url, "status": status}
                if wins(rec, rows.get(url)):
                    rows[url] = rec
    if problems:
        sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))
    return rows


def load(paths: list[str]) -> None:
    rows = read(paths)
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:   # one transaction
        known = {u for (u,) in cur.execute("SELECT url FROM pages WHERE url = ANY(%s)", (list(rows),))}
        unknown = sorted(set(rows) - known)
        if unknown:
            sys.exit(f"Nothing loaded: {len(unknown)} URLs are not in pages (load fact_pages.csv first), e.g.\n  "
                     + "\n  ".join(unknown[:10]))
        cur.executemany("UPDATE pages SET scrape_status = %s, jsonld_types = %s, updated_at = now() WHERE url = %s",
                        [(r["status"], jsonld_types(r), url) for url, r in rows.items()])
        summary = cur.execute("""
            SELECT s.domain_name, count(*), count(p.jsonld_types), count(*) FILTER (WHERE cardinality(p.jsonld_types) > 0)
            FROM pages p JOIN sites s ON s.id = p.site_id WHERE p.url = ANY(%s)
            GROUP BY s.domain_name ORDER BY 1""", (list(rows),)).fetchall()
    for domain, pages, checked, with_types in summary:
        print(f"{domain}: {pages} pages, JSON-LD checked on {checked}, found on {with_types}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    load(sys.argv[1:])

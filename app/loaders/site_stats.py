"""
Load DataForSEO Labs historical_rank_overview responses into site_stats (one row per site and month).

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.site_stats data/sites/historical_rank_overview/*.json

Input: the cached task objects written by scripts/site_history.py, one file per domain. Each has
result[0].target (the domain) and result[0].items[] with year, month and metrics.organic / metrics.paid
(count, etv, estimated_paid_traffic_cost, pos_1 ... pos_91_100).

The site must already exist (python -m app.loaders.pages creates it). Re-runnable: for each site in the
files it replaces the months the files cover, whole rows (the site sheet's columns go back to NULL, so a row
never mixes two sources). Other months are kept. Any problem stops the load before anything is written.
"""
import json
import sys
from datetime import date

import psycopg

from app.config import settings

SOURCE = "DataForSEO Labs historical_rank_overview (estimate, US Google)"
POS_11_100 = ["pos_11_20", "pos_21_30", "pos_31_40", "pos_41_50", "pos_51_60",
              "pos_61_70", "pos_71_80", "pos_81_90", "pos_91_100"]


def num(block, key):
    v = (block or {}).get(key)
    return 0 if v is None else v


def money(block, key):
    v = (block or {}).get(key)
    return None if v is None else round(v, 2)


def read(paths):
    """Validate every file and return {(domain, month): row}."""
    rows, problems = {}, []
    for path in paths:
        try:
            task = json.load(open(path, encoding="utf-8"))
            result = task["result"][0]
            domain = result["target"].strip().lower()
            items = result["items"] or []
        except (OSError, ValueError, KeyError, IndexError, TypeError) as e:
            problems.append(f"{path}: not a historical_rank_overview task ({e})")
            continue
        if not items:
            problems.append(f"{path}: no months in the response")
        for i, item in enumerate(items):
            try:
                month = date(item["year"], item["month"], 1)
                org = item["metrics"]["organic"]
                paid = item["metrics"].get("paid")
            except (KeyError, TypeError, ValueError) as e:
                problems.append(f"{path} item {i}: bad month or metrics ({e})")
                continue
            row = (
                int(num(org, "count")), round(num(org, "etv")), money(org, "estimated_paid_traffic_cost"),
                int(num(org, "pos_1")), int(num(org, "pos_2_3")), int(num(org, "pos_4_10")),
                int(sum(num(org, k) for k in POS_11_100)),
                int(num(paid, "count")), round(num(paid, "etv")), money(paid, "estimated_paid_traffic_cost"),
            )
            if any(v is not None and v < 0 for v in row):
                problems.append(f"{path} {month:%Y-%m}: negative value")
            if rows.setdefault((domain, month), row) != row:
                problems.append(f"{path} {month:%Y-%m}: {domain} month appears twice with different numbers")
    if problems:
        sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))
    return rows


def load(paths):
    rows = read(paths)
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:
        site_ids = dict(cur.execute("SELECT domain_name, id FROM sites").fetchall())
        missing = sorted({d for d, _m in rows if d not in site_ids})
        if missing:
            sys.exit(f"Nothing loaded. Sites not in the database yet: {missing} "
                     f"(add them with python -m app.loaders.pages, or insert into sites)")

        cur.executemany(
            """INSERT INTO site_stats (site_id, month, source, organic_keywords, organic_traffic,
                                       organic_traffic_cost, organic_pos_1, organic_pos_2_3, organic_pos_4_10,
                                       organic_pos_11_100, paid_keywords, paid_traffic, paid_traffic_cost,
                                       total_traffic)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (site_id, month) DO UPDATE SET
                 source = EXCLUDED.source, total_traffic = EXCLUDED.total_traffic,
                 domain_rating = NULL, backlinks = NULL, referring_domains = NULL,
                 ranking_pages = NULL, category_pages = NULL,
                 organic_keywords = EXCLUDED.organic_keywords,
                 organic_traffic = EXCLUDED.organic_traffic, organic_traffic_cost = EXCLUDED.organic_traffic_cost,
                 organic_pos_1 = EXCLUDED.organic_pos_1, organic_pos_2_3 = EXCLUDED.organic_pos_2_3,
                 organic_pos_4_10 = EXCLUDED.organic_pos_4_10, organic_pos_11_100 = EXCLUDED.organic_pos_11_100,
                 paid_keywords = EXCLUDED.paid_keywords, paid_traffic = EXCLUDED.paid_traffic,
                 paid_traffic_cost = EXCLUDED.paid_traffic_cost, created_at = now()""",
            [(site_ids[d], m, SOURCE, *r, r[1] + r[8]) for (d, m), r in sorted(rows.items())])

        for d in sorted({d for d, _m in rows}):
            months = sorted(m for dd, m in rows if dd == d)
            print(f"{d}: {len(months)} months ({months[0]:%Y-%m} to {months[-1]:%Y-%m})")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    load(sys.argv[1:])

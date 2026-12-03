"""
Load the DataForSEO keyword export into keywords, keyword_stats, keyword_subcategories, rankings.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.keywords data/kitchen/keywords/out/export/keywords.csv

Input: the team's export (data/kitchen/keywords/out/export/keywords.csv), one row per keyword x subcategory, with columns
    keyword, category, brand, search_volume, as_of, serp_features ('a;b;c'),
    {target,bestbuy,walmart}_{position,page_type,page,title,results_in_top50}
Ignored on purpose: role, is_primary, volume_source, rank_source, proposed_name, verdict.

Re-runnable: for the keywords in the file, it replaces their subcategory links and that date's
stats + rankings. Other dates are kept. Any problem stops the load before anything is written.
"""
import csv
import sys

import psycopg

from app.config import settings

TAXONOMY_DOMAIN = settings.taxonomy_domain
SITES = {"target": "target.com", "bestbuy": "bestbuy.com", "walmart": "walmart.com"}


def to_int(value):
    """'140' or '140.0' -> 140, '' -> None."""
    return int(float(value)) if value.strip() else None


def to_volume(value):
    """The export writes 0 for "no data" (see data/kitchen/keywords/out/export/README.txt), so 0 -> NULL."""
    v = to_int(value)
    return v or None


def read(path, subcategory_ids):
    """Validate the whole file and return (stats, links, ranks) keyed by keyword."""
    stats, links, ranks, problems = {}, set(), {}, []
    with open(path, encoding="utf-8", newline="") as f:
        for n, row in enumerate(csv.DictReader(f), 2):
            kw = row["keyword"].strip().lower()
            subcat_id = subcategory_ids.get(row["category"].strip())
            if subcat_id is None:
                problems.append(f"row {n}: unknown subcategory {row['category']!r}")
                continue
            links.add((kw, subcat_id))

            stat = (row["brand"].strip() or None, row["as_of"], to_volume(row["search_volume"]),
                    [s for s in row["serp_features"].split(";") if s])
            # a keyword listed under two subcategories must have the same numbers both times
            if stats.setdefault(kw, stat) != stat:
                problems.append(f"row {n}: {kw!r} appears twice with different volume/date/features")

            for prefix, domain in SITES.items():
                pos = to_int(row[f"{prefix}_position"])
                if pos is not None:
                    ranks[(kw, domain)] = (pos, row[f"{prefix}_page_type"] or None,
                                           row[f"{prefix}_page"] or None, row[f"{prefix}_title"] or None,
                                           to_int(row[f"{prefix}_results_in_top50"]))
    if problems:
        sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))
    return stats, links, ranks


def load(path):
    dsn = settings.database_url
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        subcategory_ids = dict(cur.execute(
            """SELECT c.name, c.id FROM subcategories c JOIN sites s ON s.id = c.site_id
               WHERE s.domain_name = %s""", (TAXONOMY_DOMAIN,)).fetchall())
        site_ids = dict(cur.execute("SELECT domain_name, id FROM sites").fetchall())
        missing = [d for d in SITES.values() if d not in site_ids]
        if missing:
            sys.exit(f"Sites not loaded yet: {missing} (run python -m app.loaders.pages first)")

        stats, links, ranks = read(path, subcategory_ids)

        # 1. keywords: insert new ones, refresh brand on existing ones
        for kw, (brand, *_rest) in stats.items():
            cur.execute("""INSERT INTO keywords (keyword, brand) VALUES (%s, %s)
                           ON CONFLICT (keyword) DO UPDATE SET brand = EXCLUDED.brand""", (kw, brand))
        kw_ids = dict(cur.execute("SELECT keyword, id FROM keywords WHERE keyword = ANY(%s)",
                                  (list(stats),)).fetchall())
        ids = list(kw_ids.values())

        # 2. subcategory links: replace for these keywords
        cur.execute("DELETE FROM keyword_subcategories WHERE keyword_id = ANY(%s)", (ids,))
        cur.executemany("INSERT INTO keyword_subcategories (keyword_id, subcategory_id) VALUES (%s, %s)",
                        [(kw_ids[kw], cat) for kw, cat in links])

        # 3. stats for this date (deleting them cascades to that date's rankings)
        dates = sorted({s[1] for s in stats.values()})
        cur.execute("DELETE FROM keyword_stats WHERE keyword_id = ANY(%s) AND as_of = ANY(%s::date[])",
                    (ids, dates))
        cur.executemany("""INSERT INTO keyword_stats (keyword_id, as_of, search_volume, serp_features)
                           VALUES (%s, %s, %s, %s)""",
                        [(kw_ids[kw], as_of, vol, feats) for kw, (_b, as_of, vol, feats) in stats.items()])

        # 4. rankings: one row per keyword x site that was in the top 50
        cur.executemany("""INSERT INTO rankings (keyword_id, site_id, as_of, position, page_type,
                                                 display_url, title, results_in_top50)
                           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
                        [(kw_ids[kw], site_ids[domain], stats[kw][1], *r) for (kw, domain), r in ranks.items()])

        print(f"{len(stats)} keywords, {len(links)} subcategory links, {len(ranks)} rankings ({', '.join(dates)})")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    load(sys.argv[1])

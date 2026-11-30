"""
Load Target's subcategory CSV into subcategories as a 2-level tree:
    target_category (root, parent_id NULL)  ->  product_type (child)

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.subcategories ../target_types_kitchen_appliances.csv target.com
    (the domain says whose tree this is; the site must already exist in sites)

Safe to re-run, and the row order in the CSV doesn't matter:
parents are created on first sight ("get or create"), never assumed to exist.
"""
import csv
import sys

import psycopg

from app.config import settings

# DO NOTHING returns no row when the row already exists, so we always
# follow the insert with a SELECT to get the id (works on first run and re-runs).
INSERT_NODE = """
    INSERT INTO subcategories (site_id, parent_id, name, url) VALUES (%s, %s, %s, %s)
    ON CONFLICT (site_id, parent_id, name) DO NOTHING
"""
SELECT_NODE = """
    SELECT id FROM subcategories
    WHERE site_id = %s AND parent_id IS NOT DISTINCT FROM %s AND name = %s
"""  # IS NOT DISTINCT FROM: like '=', but treats NULL = NULL as true (needed for roots)


def get_or_create(cur, site_id, parent_id, name, url=None):
    cur.execute(INSERT_NODE, (site_id, parent_id, name, url))
    return cur.execute(SELECT_NODE, (site_id, parent_id, name)).fetchone()[0]


def load(path, domain):
    dsn = settings.database_url
    roots = {}  # cache: "Kitchen Appliances" -> id, so we hit the DB once per parent, not once per row
    children = 0
    with psycopg.connect(dsn) as conn, conn.cursor() as cur, open(path, newline="", encoding="utf-8") as f:
        found = cur.execute("SELECT id FROM sites WHERE domain_name = %s", (domain,)).fetchone()
        if found is None:
            sys.exit(f"site {domain!r} not found; load its pages first (python -m app.loaders.pages)")
        site_id = found[0]
        for line_no, row in enumerate(csv.DictReader(f), 2):
            parent_name, child_name = row["target_category"].strip(), row["product_type"].strip()
            if not parent_name or not child_name:
                # Fail loudly instead of silently inserting a broken node.
                raise ValueError(f"{path} line {line_no}: empty target_category or product_type")

            if parent_name not in roots:
                roots[parent_name] = get_or_create(cur, site_id, None, parent_name, row["target_category_url"])
            get_or_create(cur, site_id, roots[parent_name], child_name)
            children += 1

        # Report what's in the table, not just what we sent (re-runs send the same rows).
        n_roots, n_kids = cur.execute(
            "SELECT count(*) FILTER (WHERE parent_id IS NULL), count(*) FILTER (WHERE parent_id IS NOT NULL) "
            "FROM subcategories WHERE site_id = %s", (site_id,)
        ).fetchone()
    print(f"read {children} rows -> table now has {n_roots} root(s), {n_kids} children")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    load(sys.argv[1], sys.argv[2])

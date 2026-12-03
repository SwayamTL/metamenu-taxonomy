"""
Load the hand-labelled golden set into page_subcategories with source = 'golden'.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.golden_matches data/kitchen/golden/v2/golden_v2_fixed.jsonl

Each golden record looks like:
    {"page_url": ..., "in_scope": true, "primary": "Single Serve Coffee Makers",
     "grades": {"Single Serve Coffee Makers": 3, "Espresso Makers": 2, "Milk Frothers": 1}}

Rules:
  - only in_scope pages are loaded. Out-of-scope pages are "not a match" even when they
    carry loose grade-1 labels (e.g. a microwave *buying guide* -> Microwave Ovens: 1).
  - one row per (page, subcategory) in grades; is_primary = (subcategory == primary).
  - names -> ids via two dicts loaded once (url -> page_id, subcategory name -> subcategory_id).
  - any page or subcategory name not found in the DB stops the load (fail loudly, load nothing).
  - re-runnable: the golden rows are replaced in one transaction, so edits to the file
    (a label removed, a grade changed) are reflected exactly.
"""
import json
import sys

import psycopg

from app.config import settings

# Whose subcategory tree the labels refer to.
TAXONOMY_DOMAIN = settings.taxonomy_domain
TAXONOMY_ROOT = settings.taxonomy_root

INSERT = """
    INSERT INTO page_subcategories (page_id, subcategory_id, grade, is_primary, source)
    VALUES (%s, %s, %s, %s, 'golden')
"""


def load(path):
    dsn = settings.database_url
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        page_ids = dict(cur.execute("SELECT url, id FROM pages").fetchall())
        # Labels in these files use Target's tree: every node under the root, at any depth
        # (names are unique per site, checked by the subcategories loader).
        subcategory_ids = dict(cur.execute(
            "WITH RECURSIVE tree AS ("
            "  SELECT r.id, r.name FROM subcategories r JOIN sites s ON s.id = r.site_id"
            "  WHERE s.domain_name = %s AND r.parent_id IS NULL AND r.name = %s"
            "  UNION ALL"
            "  SELECT c.id, c.name FROM subcategories c JOIN tree t ON c.parent_id = t.id"
            ") SELECT name, id FROM tree",
            (TAXONOMY_DOMAIN, TAXONOMY_ROOT),
        ).fetchall())

        rows, skipped, problems = [], 0, []
        with open(path, encoding="utf-8") as f:
            for line_no, line in enumerate(f, 1):
                rec = json.loads(line)
                if not rec["in_scope"]:
                    skipped += 1
                    continue
                page_id = page_ids.get(rec["page_url"])
                if page_id is None:
                    problems.append(f"line {line_no}: page not in pages table: {rec['page_url']}")
                    continue
                for name, grade in rec["grades"].items():
                    subcat_id = subcategory_ids.get(name)
                    if subcat_id is None:
                        problems.append(f"line {line_no}: unknown subcategory {name!r}")
                        continue
                    rows.append((page_id, subcat_id, grade, name == rec["primary"]))

        if problems:
            sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))

        # Replace, don't merge: the file is the source of truth for golden labels.
        cur.execute("DELETE FROM page_subcategories WHERE source = 'golden'")
        cur.executemany(INSERT, rows)
    print(f"loaded {len(rows)} golden labels; skipped {skipped} out-of-scope pages")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    load(sys.argv[1])

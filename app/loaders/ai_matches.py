"""
Load AI mapper output into page_subcategories with source = 'ai'.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.ai_matches "data/kitchen/ai_labels/pages_all(BestBuy)_categorized.jsonl"
    python -m app.loaders.ai_matches "data/kitchen/ai_labels/pages_all(Target)_categorized.jsonl"
    python -m app.loaders.ai_matches "data/kitchen/ai_labels/pages_all (walmart)_categorized.jsonl"

Each record carries one pick:  "category": {"name": "Refrigerators", "confidence": 0.99}
  - name == "out-of-scope"  -> no row (every page was processed, so "no ai row" = out of scope)
  - otherwise               -> one row: grade NULL, confidence as given, is_primary true

Re-runnable, and files don't clobber each other: before inserting, it deletes the ai rows
for the pages IN THIS FILE only. (Deleting every ai row would wipe Best Buy's labels
when you load Target's file.)
Pages must already be loaded (python -m app.loaders.pages). Unknown pages or subcategories stop the load.
"""
import json
import os
import sys

import psycopg

from app.config import settings

# Whose subcategory tree the labels refer to.
TAXONOMY_DOMAIN = settings.taxonomy_domain
TAXONOMY_ROOT = settings.taxonomy_root

OUT_OF_SCOPE = "out-of-scope"

INSERT = """
    INSERT INTO page_subcategories (page_id, subcategory_id, grade, confidence, is_primary, source)
    VALUES (%s, %s, NULL, %s, true, 'ai')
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

        file_page_ids, rows, problems, out_of_scope = [], [], [], 0
        with open(path, encoding="utf-8") as f:
            for line_no, line in enumerate(f, 1):
                if not line.strip():
                    continue
                rec = json.loads(line)
                page_id = page_ids.get(rec["page_url"])
                if page_id is None:
                    problems.append(f"line {line_no}: page not in pages table: {rec['page_url']}")
                    continue
                file_page_ids.append(page_id)

                name, conf = rec["category"]["name"], rec["category"]["confidence"]
                if name == OUT_OF_SCOPE:
                    out_of_scope += 1
                    continue
                subcat_id = subcategory_ids.get(name)
                if subcat_id is None:
                    problems.append(f"line {line_no}: unknown subcategory {name!r}")
                    continue
                rows.append((page_id, subcat_id, conf))

        if problems:
            sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))

        cur.execute(
            "DELETE FROM page_subcategories WHERE source = 'ai' AND page_id = ANY(%s)",
            (file_page_ids,),
        )
        cur.executemany(INSERT, rows)
    print(f"{os.path.basename(path)}: loaded {len(rows)} ai labels, {out_of_scope} out-of-scope pages (no row)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    load(sys.argv[1])

"""
Load page-type labels (brand / hub) into page_type_labels.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.page_types golden data/kitchen/golden/v2/golden_v2_fixed.jsonl
    python -m app.loaders.page_types ai     "data/kitchen/ai_labels/pages_all(BestBuy)_page_types.jsonl"

Formats
  golden: the golden file as it is:   {"page_url": ..., "brand": true, "hub": false, ...}
          all 500 pages are loaded, in scope or not (page type doesn't depend on topic).
  ai:     proposed format for Jev's output (agree it with the team):
          {"page_url": ..., "page_type": {"is_brand": true, "is_hub": false, "confidence": 0.93}}
          One record per page, for EVERY page Jev saw (false/false is a real answer).

Re-runnable: replaces this source's rows for the pages in the file only.
Unknown pages stop the load (python -m app.loaders.pages first).
"""
import json
import sys

import psycopg

from app.config import settings

INSERT = """
    INSERT INTO page_type_labels (page_id, source, is_brand, is_hub, confidence)
    VALUES (%s, %s, %s, %s, %s)
"""


def parse(source, rec):
    """Return (is_brand, is_hub, confidence) from one record, for either format."""
    if source == "golden":
        return bool(rec["brand"]), bool(rec["hub"]), None
    pt = rec["page_type"]
    return bool(pt["is_brand"]), bool(pt["is_hub"]), pt["confidence"]


def load(source, path):
    if source not in ("golden", "ai"):
        sys.exit("source must be 'golden' or 'ai'")
    dsn = settings.database_url
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        page_ids = dict(cur.execute("SELECT url, id FROM pages").fetchall())
        rows, problems = [], []
        with open(path, encoding="utf-8") as f:
            for line_no, line in enumerate(f, 1):
                if not line.strip():
                    continue
                rec = json.loads(line)
                page_id = page_ids.get(rec["page_url"])
                if page_id is None:
                    problems.append(f"line {line_no}: page not in pages table: {rec['page_url']}")
                    continue
                try:
                    rows.append((page_id, source, *parse(source, rec)))
                except (KeyError, TypeError) as e:
                    problems.append(f"line {line_no}: missing field {e}")
        if problems:
            sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))

        cur.execute("DELETE FROM page_type_labels WHERE source = %s AND page_id = ANY(%s)",
                    (source, [r[0] for r in rows]))
        cur.executemany(INSERT, rows)
    brands = sum(r[2] for r in rows)
    hubs = sum(r[3] for r in rows)
    print(f"{source}: {len(rows)} pages labelled ({brands} brand, {hubs} hub)")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    load(sys.argv[1], sys.argv[2])

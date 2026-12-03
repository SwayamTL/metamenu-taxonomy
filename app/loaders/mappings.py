"""
Load the Baby mapper's output (one JSONL row per URL, both retailers) into the label tables.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.mappings "../New Data (Baby Category)/baby-20261203T071958Z.jsonl"

Load the pages first (python -m app.loaders.semrush_pages) and the taxonomy (python -m app.loaders.subcategories).

What goes where (every URL in the file must already be in pages)
  page_mappings      : the mapper's verdict for every URL: status, scope, method, reason, flags, candidates,
                       spans, proposed_term, taxonomy/rules version. Excluded and review URLs keep only this.
  page_subcategories : status = mapped -> one PRIMARY 'ai' label on the deepest named level
                       (sub_subcategory > subcategory > category > division = the root). Confidence is the
                       mapper's node confidence from `evidence` ("jev node: ... (0.96)"), NULL when it gave none
                       (code and manual matches). Manual overrides are the mapper's final answer: also 'ai'.
                       multi_category pages also get one NON-primary row per spanned category: the API counts
                       primary rows only, so a span shows where a page reaches without adding to any rollup.
  pages.page_type    : the mapper's page type (category_page, category_hub, deals, brand_shop, ...).
  page_facets        : the mapper's facets (brand, size, age_stage, ...).
  page_type_labels   : source 'ai': is_brand (brand_shop, or a brand facet), is_hub (category_hub, or a division hub),
                       is_promo (any merchandising page: deals, seasonal, gifts, new arrivals, character / curated
                       shops, business, not a collection). Confidence = the mapper's page-type confidence; pages
                       without one get no row.
  proposals          : a page whose proposed_term names an open proposed node under its label moves onto it
                       (app/proposals.py), so a reload keeps the state the rules job left.
  subcategories.url  : for the taxonomy's own site (TAXONOMY_DOMAIN), each node's own page: an UNFILTERED page
                       labelled exactly with the node, the one the mapper matched by name first (method code:exact:
                       Target's "Baby Bath" page, not its busier "Bath Tubs & Seats" page), then the highest traffic
                       (multi-category pages last, so the root gets the division hub). NULL = the client has no
                       unfiltered page there (maybe only filter variants).

The whole file is checked first (known URLs, known node names, valid statuses); nothing is written if a row
is bad. Re-runnable: replaces this loader's rows (ai labels, verdicts, facets, ai page types) for the URLs in the file.
"""
import json
import re
import sys

import psycopg

from app.config import settings
from app.proposals import place_pages

STATUSES = ("mapped", "excluded", "review")
HUB_TYPES = {"category_hub"}
CATEGORY_TYPES = {"category_page", "category_hub", "brand_shop"}   # everything else is merchandising (promo)
CONFIDENCE = re.compile(r"\((0(?:\.\d+)?|1(?:\.0+)?)\)")

TREE_SQL = """
WITH RECURSIVE tree AS (
  SELECT r.id, r.name FROM subcategories r JOIN sites s ON s.id = r.site_id
  WHERE s.domain_name = %s AND r.parent_id IS NULL AND r.name = %s
  UNION ALL
  SELECT c.id, c.name FROM subcategories c JOIN tree t ON c.parent_id = t.id
)
SELECT name, id FROM tree
"""

# Each node's own page on the taxonomy's site: an UNFILTERED page labelled with the node (a brand or size filter of a
# collection is not the client's page for it), a page that spans several categories last, then by traffic.
NODE_URL_SQL = """
WITH RECURSIVE tree AS (
  SELECT r.id FROM subcategories r JOIN sites s ON s.id = r.site_id
  WHERE s.domain_name = %(domain)s AND r.parent_id IS NULL AND r.name = %(root)s
  UNION ALL
  SELECT c.id FROM subcategories c JOIN tree t ON c.parent_id = t.id
),
cleared AS (UPDATE subcategories SET url = NULL WHERE id IN (SELECT id FROM tree) RETURNING id),
main AS (
  SELECT DISTINCT ON (m.subcategory_id) m.subcategory_id, p.url
  FROM page_subcategories m
  JOIN pages p ON p.id = m.page_id
  JOIN sites s ON s.id = p.site_id AND s.domain_name = %(domain)s
  LEFT JOIN LATERAL (SELECT est_monthly_traffic FROM page_stats WHERE page_id = p.id
                     ORDER BY as_of DESC LIMIT 1) st ON true
  LEFT JOIN page_mappings pm ON pm.page_id = p.id
  WHERE m.source = 'ai' AND m.is_primary AND m.subcategory_id IN (SELECT id FROM tree)
    AND p.is_filtered IS NOT TRUE
  ORDER BY m.subcategory_id, pm.scope = 'multi_category', coalesce(pm.method ~ %(exact)s, false) DESC,
           st.est_monthly_traffic DESC NULLS LAST, p.id
)
SELECT subcategory_id, url FROM main
"""
# The mapper's methods that matched a page to a node by its name (code:exact, code:exact-nobaby), not by an alias.
EXACT_METHOD = r"^code:exact(-nobaby)?(\+|$)"


def node_url_params() -> dict:
    return {"domain": settings.taxonomy_domain, "root": settings.taxonomy_root, "exact": EXACT_METHOD}


def confidence(evidence, prefix):
    """The number in the first evidence line starting with prefix, e.g. 'jev node: Car Seats (0.96)'."""
    for e in evidence:
        if e.startswith(prefix):
            m = CONFIDENCE.search(e)
            return float(m.group(1)) if m else None
    return None


def deepest(rec):
    for level in ("sub_subcategory", "subcategory", "category", "division"):
        if rec.get(level):
            return rec[level]
    return None


def load(path):
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:   # one transaction
        page_ids = dict(cur.execute("SELECT url, id FROM pages").fetchall())
        nodes = dict(cur.execute(TREE_SQL, (settings.taxonomy_domain, settings.taxonomy_root)).fetchall())
        if not nodes:
            sys.exit(f"No taxonomy {settings.taxonomy_root!r} on {settings.taxonomy_domain}: "
                     "load it first (python -m app.loaders.subcategories)")

        verdicts, labels, spans, facets, types, page_types, problems, seen = [], [], [], [], [], [], [], set()
        with open(path, encoding="utf-8") as f:
            for n, line in enumerate(f, 1):
                if not line.strip():
                    continue
                rec = json.loads(line)
                url = rec["url"]
                page_id = page_ids.get(url)
                if page_id is None:
                    problems.append(f"line {n}: page not in pages table: {url}")
                    continue
                if page_id in seen:
                    problems.append(f"line {n}: {url} appears twice")
                    continue
                seen.add(page_id)
                if rec["status"] not in STATUSES:
                    problems.append(f"line {n}: status {rec['status']!r} is not one of {STATUSES}")
                    continue
                verdicts.append((page_id, rec["status"], rec["scope"], rec.get("method"), rec.get("reason"),
                                 rec.get("flags") or [], rec.get("candidates") or [],
                                 rec.get("spans_categories") or [], rec.get("proposed_term"),
                                 rec.get("taxonomy_version"), rec.get("rules_version")))
                page_types.append((rec.get("page_type"), page_id))
                for fct in {(x["type"], x["value"]): x for x in rec.get("facets") or [] if x.get("value")}.values():
                    facets.append((page_id, fct["type"], str(fct["value"]), fct.get("source") or "unknown"))

                pt_conf = confidence(rec.get("evidence") or [], "jev page_type")
                if pt_conf is not None:
                    pt = rec.get("page_type")
                    is_brand = pt == "brand_shop" or any(x["type"] == "brand" for x in rec.get("facets") or [])
                    types.append((page_id, is_brand, pt in HUB_TYPES or rec["scope"] == "division_hub",
                                  pt not in CATEGORY_TYPES, pt_conf))

                if rec["status"] != "mapped":
                    continue
                name = deepest(rec)
                if name not in nodes:
                    problems.append(f"line {n}: unknown taxonomy node {name!r}")
                    continue
                labels.append((page_id, nodes[name], confidence(rec.get("evidence") or [], "jev node")))
                for cat in rec.get("spans_categories") or []:
                    if cat not in nodes:
                        problems.append(f"line {n}: unknown spanned category {cat!r}")
                    elif nodes[cat] != nodes[name]:
                        spans.append((page_id, nodes[cat]))

        if problems:
            sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))

        ids = list(seen)
        cur.execute("DELETE FROM page_subcategories WHERE source = 'ai' AND page_id = ANY(%s)", (ids,))
        cur.execute("DELETE FROM page_mappings WHERE page_id = ANY(%s)", (ids,))
        cur.execute("DELETE FROM page_facets WHERE page_id = ANY(%s)", (ids,))
        cur.execute("DELETE FROM page_type_labels WHERE source = 'ai' AND page_id = ANY(%s)", (ids,))
        cur.executemany("""
            INSERT INTO page_mappings (page_id, status, scope, method, reason, flags, candidates, spans_categories,
                                       proposed_term, taxonomy_version, rules_version)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""", verdicts)
        cur.executemany("UPDATE pages SET page_type = %s WHERE id = %s", page_types)
        cur.executemany("INSERT INTO page_facets (page_id, facet_type, value, source) VALUES (%s, %s, %s, %s)",
                        facets)
        cur.executemany("""
            INSERT INTO page_type_labels (page_id, source, is_brand, is_hub, is_promo, confidence)
            VALUES (%s, 'ai', %s, %s, %s, %s)""", types)
        cur.executemany("""
            INSERT INTO page_subcategories (page_id, subcategory_id, grade, confidence, is_primary, source)
            VALUES (%s, %s, NULL, %s, true, 'ai')""", labels)
        cur.executemany("""
            INSERT INTO page_subcategories (page_id, subcategory_id, grade, confidence, is_primary, source)
            VALUES (%s, %s, NULL, NULL, false, 'ai') ON CONFLICT DO NOTHING""", spans)

        # Pages of a term we added as a proposal go to that proposal (app/proposals.py), as after every rules run.
        placed = place_pages(cur)
        main_urls = cur.execute(NODE_URL_SQL, node_url_params()).fetchall()
        cur.executemany("UPDATE subcategories SET url = %s WHERE id = %s", [(u, i) for i, u in main_urls])

    print(f"{len(verdicts)} pages: {len(labels)} labels, {len(spans)} category spans, {len(facets)} facets, "
          f"{len(types)} page types, {placed} filed under proposals; "
          f"{len(main_urls)} nodes got a {settings.taxonomy_domain} page")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    load(sys.argv[1])

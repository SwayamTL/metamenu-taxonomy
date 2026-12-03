"""
Check that a project's subcategory tree matches the client's type list, and that every node is marked right.

Usage:
    python -m app.jobs.check_tree data/kitchen/taxonomy/target_types_kitchen_appliances.csv [project_id]   (project_id defaults to 1)

The CSV is the flat type list scraped from the client's site (columns product_type, target_category).
Reads only; changes nothing. Exits 1 when there is an ERROR, so it can run in CI.

What it checks:
  1. Membership and source
     - every type in the CSV is in the project's tree, with source = 'client_site'
     - the tree's root is the CSV's target_category
     - a node that is NOT in the CSV is either a group from the client's menu (source client_site, with a menu url)
       or a proposal of ours (source ai / human). A client_site node with neither is an ERROR.
  2. Names: types the sidebar shows under another name (display_name), so you can spot a wrong one.
  3. Status: recomputes every type's status from the raw rows (AI primary page labels, keywords, rankings) and
     compares it with what the API sends. A difference is an ERROR. Each gap gets its reason.
  4. Gap evidence: for each gap, anything that suggests the client DOES have a page for it after all:
     a grade-3 golden label on a client page, or a client page whose URL / h1 contains the type's name.
  5. The sidebar with "Show content gaps" off: which client types it hides, and which children move up a level.
"""
import csv
import re
import sys
from collections import defaultdict

from sqlalchemy import text

from app.db import SessionLocal
from app.routers.common import get_project
from app.routers.subcategories import MIN_TRAFFIC, subcategory_tree

# Own pages per (type, site): AI primary labels only, the same labels the API counts. main_traffic is the
# site's main (highest-traffic) page for the type.
OWN_PAGES_SQL = """
SELECT subcategory_id, site_id, count(DISTINCT page_id) AS pages, max(est_monthly_traffic) AS main_traffic
FROM project_pages
WHERE project_id = :project_id AND source = 'ai' AND is_primary
GROUP BY subcategory_id, site_id
"""

# Own keywords per type, latest snapshot: the client's best position and the keywords only competitors rank for.
OWN_KEYWORDS_SQL = """
WITH latest AS (
  SELECT DISTINCT ON (keyword_id) keyword_id, as_of FROM keyword_stats ORDER BY keyword_id, as_of DESC
),
kw AS (
  SELECT m.subcategory_id, m.keyword_id,
         (SELECT min(position) FROM rankings r
           WHERE r.keyword_id = l.keyword_id AND r.as_of = l.as_of AND r.site_id = :client) AS client_pos,
         EXISTS (SELECT 1 FROM rankings r
           WHERE r.keyword_id = l.keyword_id AND r.as_of = l.as_of AND r.site_id = ANY(:competitors)) AS comp_ranks
  FROM keyword_subcategories m JOIN latest l ON l.keyword_id = m.keyword_id
)
SELECT subcategory_id, count(*) AS keywords, min(client_pos) AS best,
       count(*) FILTER (WHERE comp_ranks AND client_pos IS NULL) AS gap_keywords
FROM kw GROUP BY subcategory_id
"""

NODES_SQL = "SELECT id, name, source, url FROM subcategories WHERE site_id = :client"

# Grade 3 = the page is mainly about the type (data/kitchen/golden/v2/RUBRIC.md). Grades 1-2 are too loose for this:
# the "Kitchen Appliances" hub page carries a grade 2 for nearly every type.
GOLDEN_SQL = """
SELECT ps.subcategory_id, p.url
FROM page_subcategories ps JOIN pages p ON p.id = ps.page_id
WHERE ps.source = 'golden' AND ps.grade = 3 AND p.site_id = :client
"""

CLIENT_PAGES_SQL = "SELECT url, coalesce(h1[1], '') AS h1 FROM pages WHERE site_id = :client AND fetch_status = 'ok'"


def expected_status(own_pages: dict, kw: dict | None, client: int, competitors: list[int]):
    """The status rule, written out again on purpose so the API's version is checked against it.
    own_pages: site_id -> main page traffic (None = the site has pages, but no traffic data yet)."""
    if client in own_pages:
        mine = own_pages[client] or 0
        if mine < MIN_TRAFFIC:
            return "not-ranking"
        best = max((own_pages[c] or 0 for c in competitors if c in own_pages), default=0)
        return "performing" if mine >= best else "potential"
    if any(c in own_pages for c in competitors) or (kw and kw["gap_keywords"]):
        return "gap"
    return None


def stem(name: str) -> str:
    """'Keg Refrigerators' -> 'keg refrigerator': enough to find the type's name in a URL or heading."""
    words = re.sub(r"[^a-z0-9 ]", " ", name.lower()).split()
    return " ".join(w[:-1] if w.endswith("s") and len(w) > 3 else w for w in words)


def main(csv_path: str, project_id: int) -> int:
    with open(csv_path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    types = [r["product_type"].strip() for r in rows]
    roots = {r["target_category"].strip() for r in rows}

    db = SessionLocal()
    try:
        project = get_project(project_id, db)
        client, competitors = project.client_site_id, project.competitor_site_ids
        p = {"project_id": project_id, "client": client, "competitors": competitors}
        tree = subcategory_tree(project, db)                     # exactly what the sidebar gets
        nodes = {r.id: r for r in db.execute(text(NODES_SQL), p)}
        own_pages = defaultdict(dict)
        for r in db.execute(text(OWN_PAGES_SQL), p):
            own_pages[r.subcategory_id][r.site_id] = r.main_traffic
        own_kw = {r.subcategory_id: r._mapping for r in db.execute(text(OWN_KEYWORDS_SQL), p)}
        golden = defaultdict(set)
        for r in db.execute(text(GOLDEN_SQL), p):
            golden[r.subcategory_id].add(r.url)
        client_pages = list(db.execute(text(CLIENT_PAGES_SQL), p))
    finally:
        db.close()

    errors, warnings = [], []
    by_name = {n.name: n for n in tree}
    by_id = {n.id: n for n in tree}
    children = defaultdict(list)
    for n in tree:
        children[n.parent_id].append(n)
    csv_types = set(types)

    # 1. membership and source
    print(f"== 1. Membership and source ({len(types)} types in {csv_path})")
    root = next(n for n in tree if n.parent_id is None)
    if root.name not in roots:
        errors.append(f"root is {root.name!r}, the CSV says {sorted(roots)}")
    for t in types:
        if t not in by_name:
            errors.append(f"type {t!r} is not in project {project_id}'s tree")
        elif by_name[t].source != "client_site":
            errors.append(f"type {t!r} has source {by_name[t].source!r}, expected client_site")
    groups, proposals = [], []
    for n in tree:
        if n.name in csv_types or n.id == root.id:
            continue
        if n.source == "client_site":
            if nodes[n.id].url:
                groups.append(n.display_name)
            else:
                errors.append(f"{n.name!r} says client_site but is not in the CSV and has no client menu page")
        else:
            proposals.append(f"{n.display_name} ({n.source})")
    found = sum(t in by_name for t in types)
    print(f"   {found}/{len(types)} types in the tree; root {root.name!r}")
    print(f"   {len(groups)} groups from the client's menu: {', '.join(sorted(groups))}")
    print(f"   {len(proposals)} proposals of ours" + (f": {', '.join(proposals)}" if proposals else ""))

    # 2. names
    renamed = [(n.name, n.display_name) for n in tree if n.name in csv_types and n.display_name != n.name]
    print(f"\n== 2. Types shown under the client's menu name ({len(renamed)})")
    for name, shown in sorted(renamed):
        print(f"   {name:45} shown as  {shown}")

    # 3. status, recomputed
    print("\n== 3. Status of each type (recomputed from raw rows vs the API)")
    counts = defaultdict(int)
    gap_reasons = {}
    for t in types:
        n = by_name.get(t)
        if n is None:
            continue
        pages, kw = own_pages.get(n.id, {}), own_kw.get(n.id)
        counts[n.status] += 1
        if not pages and kw is None:
            # no data of its own: the API judges it on its children (or has nothing to say)
            if n.child_count == 0 and n.status is not None:
                errors.append(f"{t!r}: no pages or keywords of its own, yet the API says {n.status}")
            continue
        want = expected_status(pages, kw, client, competitors)
        if want != n.status:
            errors.append(f"{t!r}: the API says {n.status}, the raw rows say {want}")
        if n.status == "gap":
            comp = ", ".join(f"site {s}: main page {pages[s] if pages[s] is not None else 'no data'} visits/month"
                             for s in competitors if s in pages)
            gap_reasons[t] = (f"client has no page; " + (f"competitors have pages ({comp})" if comp else
                              "no competitor page") + f"; {kw['gap_keywords'] if kw else 0} keyword(s) only competitors rank for")
    print("   " + ", ".join(f"{k or 'none'}: {v}" for k, v in sorted(counts.items(), key=lambda kv: str(kv[0]))))
    print("   (gap = one of the client's own types for which the client has no category page, while a competitor"
          " has one or ranks for its keywords. It is real data, not an addition.)")

    # 4. gap evidence
    print(f"\n== 4. Gaps ({len(gap_reasons)}), and anything suggesting the client has a page after all")
    for t, reason in sorted(gap_reasons.items()):
        n = by_name[t]
        hints = [f"golden grade 3 on {u}" for u in sorted(golden.get(n.id, ()))]
        s = stem(t)
        for page in client_pages:
            hay = stem(page.url.replace("-", " ").split("/-/")[0]) + " | " + stem(page.h1)
            if s in hay:
                hints.append(f"name match {page.url}")
        print(f"   {t}: {reason}")
        for h in hints[:3]:
            print(f"      ? {h}")
        if hints:
            warnings.append(f"{t!r} is a gap, but {len(hints)} hint(s) say the client may have a page (see ?)")

    # 5. the sidebar with content gaps off
    print("\n== 5. Sidebar with 'Show content gaps' off")
    hidden = [n for n in tree if n.status == "gap" or n.placement == "added"]
    lifted = []
    for n in tree:
        if n in hidden or n.parent_id is None:
            continue
        a = by_id.get(n.parent_id)
        hops = 0
        while a is not None and a in hidden:
            hops, a = hops + 1, by_id.get(a.parent_id)
        if hops:
            lifted.append(f"{n.display_name} -> under {a.display_name if a else '(top)'}")
    print(f"   hides {len(hidden)} nodes ({sum(n.name in csv_types for n in hidden)} of them client types)")
    for line in lifted:
        print(f"   moves up: {line}")

    print()
    for w in warnings:
        print(f"WARNING {w}")
    for e in errors:
        print(f"ERROR {e}")
    print(f"{len(errors)} error(s), {len(warnings)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) == 3 else 1))

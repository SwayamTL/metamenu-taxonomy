"""
List topics that two sites file at different depths of the tree, so the page-level table can't line them up.

Usage:
    python -m app.jobs.check_label_depth [project_id] [--min-traffic N] [--csv]   (project_id defaults to 1)

Example: Walmart's Pampers, Huggies and Size 1-7 diaper pages are labelled with the category "Diapers & Training
Pants", Target's Pampers, Huggies and Size 5 filters with its child "Disposable Diapers". On the Disposable Diapers
screen Walmart then looks absent, and on the category's screen Target does.

A finding: site A has pages for a topic (app/topics.py: a brand, a size, a type) labelled with node P, while
another site files the same topic only below P (under C, and not at P or above), and A has no page for it
anywhere under C. Each line
names A's best page, so the mapping pipeline (Scraping/Matching) can move it with an override. Topics where
neither side earns --min-traffic visits a month (default MIN_TRAFFIC) are left out.

Not caught: a collection page with no topic of its own (Walmart's plain "Diapers" page, 12,243 visits, is
"about" Diapers & Training Pants as far as its words go); look at the parents of the findings for those.
Reads only; changes nothing.
"""
import csv
import sys
from collections import defaultdict

from sqlalchemy import text

from app.db import SessionLocal
from app.routers.common import PROJECT_TREE_CTE
from app.routers.subcategories import MIN_TRAFFIC
from app.topics import page_topic

PAGES_SQL = PROJECT_TREE_CTE + """
SELECT pp.subcategory_id, pp.site_name, pp.page_id, pp.url, pp.est_monthly_traffic AS traffic,
       pp.is_filtered, pp.collection_key, p.filter_type, p.filter_value, p.h1[1] AS h1,
       coalesce((SELECT array_agg(ARRAY[f.facet_type, f.value]) FROM page_facets f WHERE f.page_id = pp.page_id),
                '{}') AS facets
FROM project_pages pp JOIN pages p ON p.id = pp.page_id
WHERE pp.project_id = :project_id AND pp.source = 'ai' AND pp.is_primary
  AND pp.subcategory_id IN (SELECT id FROM tree)
"""
TREE_SQL = PROJECT_TREE_CTE + "SELECT id, parent_id, name, level FROM tree"


def findings(db, project_id: int, min_traffic: int) -> list[dict]:
    nodes = {r["id"]: r for r in db.execute(text(TREE_SQL), {"project_id": project_id}).mappings()}

    def ancestors(n):                              # parents' ids, nearest first, root left out
        out, p = [], nodes[n]["parent_id"]
        while p is not None and nodes[p]["parent_id"] is not None:
            out.append(p)
            p = nodes[p]["parent_id"]
        return out

    site_words = {w.lower() for (name,) in db.execute(text("SELECT name FROM sites")) for w in name.split()}
    # (topic key, site) -> node -> pages
    filed = defaultdict(lambda: defaultdict(list))
    for r in db.execute(text(PAGES_SQL), {"project_id": project_id}).mappings():
        n = r["subcategory_id"]
        if nodes[n]["parent_id"] is None:
            continue
        p = {**r, "facets": [tuple(f) for f in r["facets"]]}
        t = page_topic(p, nodes[n]["name"], site_words, [nodes[a]["name"] for a in ancestors(n)])
        if t is not None:
            filed[t.key, r["site_name"]][n].append({**p, "label": t.label})

    sites = {s for _, s in filed}
    out = []
    for (key, site), by_node in filed.items():
        for parent, pages in by_node.items():
            for other in sites - {site}:
                theirs = filed.get((key, other), {})
                if any(n == parent or n in ancestors(parent) for n in theirs):
                    continue                       # the other site files it here (or higher) too: they meet
                deeper = {n: ps for n, ps in theirs.items() if parent in ancestors(n)
                          and not any(n == m or n in ancestors(m) for m in by_node)}
                if not deeper:
                    continue
                mine = sum(p["traffic"] or 0 for p in pages)
                their = sum(p["traffic"] or 0 for ps in deeper.values() for p in ps)
                if max(mine, their) < min_traffic:
                    continue
                best = max(pages, key=lambda p: p["traffic"] or 0)
                children = sorted(deeper, key=lambda n: -sum(p["traffic"] or 0 for p in deeper[n]))
                out.append({"topic": best["label"], "site": site, "filed_under": nodes[parent]["name"],
                            "other_site": other,
                            "other_filed_under": "; ".join(nodes[n]["name"] for n in children),
                            "traffic": mine, "other_traffic": their, "pages": len(pages), "url": best["url"]})
    return sorted(out, key=lambda f: -max(f["traffic"], f["other_traffic"]))


def main(argv: list[str]) -> None:
    args = [a for a in argv if not a.startswith("--")]
    project_id = int(args[0]) if args else 1
    min_traffic = int(argv[argv.index("--min-traffic") + 1]) if "--min-traffic" in argv else MIN_TRAFFIC
    if "--min-traffic" in argv:
        args = [a for a in args if a != str(min_traffic)]
    with SessionLocal() as db:
        rows = findings(db, project_id, min_traffic)
    if "--csv" in argv:
        w = csv.DictWriter(sys.stdout, fieldnames=list(rows[0]) if rows else ["topic"])
        w.writeheader()
        w.writerows(rows)
        return
    print(f"{len(rows)} topics filed at different depths (at least {min_traffic} visits a month on one side)\n")
    for f in rows:
        print(f"{f['topic']}: {f['site']} files it under {f['filed_under']} ({f['traffic']:,} visits, "
              f"{f['pages']} pages), {f['other_site']} under {f['other_filed_under']} ({f['other_traffic']:,})\n"
              f"    {f['url']}")


if __name__ == "__main__":
    main(sys.argv[1:])

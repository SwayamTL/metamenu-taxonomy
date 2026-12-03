"""
Load a client's subcategory tree into subcategories.

Usage:
    (DATABASE_URL comes from .env, see app/config.py)
    python -m app.loaders.subcategories "../New Data (Baby Category)/baby_category_mappings/output_target/dim_taxonomy.csv" target.com
    python -m app.loaders.subcategories "../Old Data/target_tree_kitchen_appliances.csv" target.com
    (the domain says whose tree this is; the site must already exist in sites)

Three file formats:
  * TAXONOMY (Baby): the mapping pipeline's dim_taxonomy.csv: node_id, parent_id, node_name, product_type_id.
    node_id ("BP.02.01") is stored as `code`, product_type_id ("BP-0012", leaves only) as `product_type_id`.
    Every node is client_site (the agreed taxonomy) and has no url.
  * TREE (preferred): columns name, parent[, url, display_name, source]. One row per node, the root has an empty parent.
    url = the client's own menu page (empty = not on the client's site, a node we added);
    display_name = what the client's site calls the node, when it differs from name;
    source = client_site (scraped from the client's site, the default) or ai / human (a node we propose).
    Built by ../scripts/build_tree.py from Target's menu + the flat type list.
  * FLAT (the original type list): columns product_type, target_category, target_category_url.
    Read as root = target_category, child = product_type, i.e. a 2-level tree. Every node is client_site.

Nodes are matched BY NAME within the site's tree, because every other loader (ai_matches, golden_matches,
keywords) looks subcategories up by name, so names must be unique per site (checked).
An existing node keeps its id and is MOVED to its new parent (UPDATE parent_id), so page labels, keyword links,
recommendations and plan items that point at it stay valid. New nodes are inserted. Nodes in the database but
not in the file are left alone and listed, never deleted: removing one would drop its labels too.

The whole file is checked first (one root, known parents, no cycles, unique names and URLs);
any problem stops the load before anything is written. Safe to re-run.
"""
import csv
import sys

import psycopg

from app.config import settings

SOURCES = ("client_site", "ai", "human")


def read(path):
    """Return [(name, parent or None, url or None, display_name or None, source, code or None, product_type_id or None)],
    parents before children.
    Exits on any problem."""
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        sys.exit(f"{path}: no rows")
    nodes, problems = {}, []
    if "node_id" in rows[0] and "node_name" in rows[0]:
        names = {r["node_id"].strip(): r["node_name"].strip() for r in rows}
        for n, r in enumerate(rows, 2):
            name, parent_code = r["node_name"].strip(), r["parent_id"].strip()
            if not name:
                problems.append(f"line {n}: empty node_name")
            elif name in nodes:
                problems.append(f"line {n}: {name!r} appears twice (names must be unique)")
            elif parent_code and parent_code not in names:
                problems.append(f"line {n}: parent_id {parent_code!r} is not a node_id in the file")
            else:
                nodes[name] = (names[parent_code] if parent_code else None, None, None, "client_site",
                               r["node_id"].strip(), (r.get("product_type_id") or "").strip() or None)
    elif "name" in rows[0] and "parent" in rows[0]:
        for n, r in enumerate(rows, 2):
            name, parent = r["name"].strip(), r["parent"].strip() or None
            if not name:
                problems.append(f"line {n}: empty name")
            elif name in nodes:
                problems.append(f"line {n}: {name!r} appears twice (names must be unique)")
            else:
                source = (r.get("source") or "").strip() or "client_site"
                if source not in SOURCES:
                    problems.append(f"line {n}: source {source!r} is not one of {SOURCES}")
                nodes[name] = (parent, (r.get("url") or "").strip() or None,
                               (r.get("display_name") or "").strip() or None, source, None, None)
    elif "product_type" in rows[0]:
        for n, r in enumerate(rows, 2):
            root, child = r["target_category"].strip(), r["product_type"].strip()
            if not root or not child:
                problems.append(f"line {n}: empty target_category or product_type")
                continue
            nodes.setdefault(root, (None, r["target_category_url"].strip() or None, None, "client_site", None, None))
            if child in nodes:
                problems.append(f"line {n}: {child!r} appears twice (names must be unique)")
            nodes[child] = (root, None, None, "client_site", None, None)
    else:
        sys.exit(f"{path}: expected columns node_id,parent_id,node_name[,product_type_id] or name,parent[,url] "
                 "or product_type,target_category,target_category_url")

    roots = [k for k, (p, *_rest) in nodes.items() if p is None]
    if len(roots) != 1:
        problems.append(f"expected exactly one root (empty parent), found {roots}")
    for k, (p, *_rest) in nodes.items():
        if p is not None and p not in nodes:
            problems.append(f"{k!r}: parent {p!r} is not in the file")
    urls = [u for _p, u, *_rest in nodes.values() if u]
    for u in {u for u in urls if urls.count(u) > 1}:
        problems.append(f"url used by more than one node: {u}")
    if problems:
        sys.exit("Nothing loaded. Fix these first:\n  " + "\n  ".join(problems[:20]))

    ordered, placed = [], set()
    while len(ordered) < len(nodes):                       # parents first; a cycle makes no progress
        ready = [k for k, (p, *_rest) in nodes.items() if k not in placed and (p is None or p in placed)]
        if not ready:
            sys.exit("Nothing loaded. Cycle among: " + ", ".join(sorted(set(nodes) - placed)))
        for k in ready:
            ordered.append((k, *nodes[k]))
            placed.add(k)
    return ordered


def load(path, domain):
    nodes = read(path)
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:   # one transaction
        found = cur.execute("SELECT id FROM sites WHERE domain_name = %s", (domain,)).fetchone()
        if found is None:
            sys.exit(f"site {domain!r} not found; load its pages first (python -m app.loaders.pages)")
        site_id = found[0]
        existing, by_code = {}, {}
        for node_id, name, code in cur.execute("SELECT id, name, code FROM subcategories WHERE site_id = %s",
                                               (site_id,)):
            if name in existing:
                sys.exit(f"Nothing loaded. {domain} already has two subcategories named {name!r}; fix that first")
            existing[name] = node_id
            if code:
                by_code[code] = node_id
        # A node with a code is matched on it (a rename keeps its id); otherwise on its name.
        match = {name: by_code.get(code) or existing.get(name) for name, *_r, code, _pt in nodes}

        ids, moved, added, unchanged = {}, 0, 0, 0
        # Free the URLs first: a URL can move from one node to another inside this load.
        cur.execute("UPDATE subcategories SET url = NULL WHERE id = ANY(%s)",
                    ([i for i in match.values() if i],))
        for name, parent, url, display_name, source, code, product_type_id in nodes:
            parent_id = ids[parent] if parent else None
            if match[name]:
                node_id = match[name]
                before = cur.execute("SELECT parent_id FROM subcategories WHERE id = %s", (node_id,)).fetchone()[0]
                cur.execute("UPDATE subcategories SET parent_id = %s, name = %s, url = %s, display_name = %s, "
                            "source = %s, code = %s, product_type_id = %s WHERE id = %s",
                            (parent_id, name, url, display_name, source, code, product_type_id, node_id))
                if before == parent_id:
                    unchanged += 1
                else:
                    moved += 1
            else:
                node_id = cur.execute(
                    "INSERT INTO subcategories (site_id, parent_id, name, url, display_name, source, code, "
                    "product_type_id) VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id",
                    (site_id, parent_id, name, url, display_name, source, code, product_type_id)).fetchone()[0]
                added += 1
            ids[name] = node_id

        leftover = sorted(n for n, i in existing.items() if i not in ids.values())
    print(f"{len(nodes)} nodes: {added} added, {moved} moved, {unchanged} already in place")
    if leftover:
        print(f"In the database but not in the file (kept, not deleted): {leftover}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    load(sys.argv[1], sys.argv[2])

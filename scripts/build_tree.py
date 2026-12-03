#!/usr/bin/env python3
"""
Build Target's Kitchen Appliances subcategory TREE (option C, "hybrid") from the flat type list.

  * Frame  = Target's own menu (the breadcrumbs of the crawled target.com pages under Kitchen Appliances).
  * Leaves = the 124 product types in target_types_kitchen_appliances.csv, every one placed exactly once.
  * Hybrid = parts and accessories sit under the appliance they belong to (Air Fryers > Air Fryer Inserts),
             not in Target's single "Kitchen Appliance Parts & Accessories" bucket.
  * When a type IS a menu node (Fryers > Air Fryers, Pizza Ovens), the type takes that place and keeps
    its own name, so no "Air Fryers > Air Fryers". Names stay unique: loaders look subcategories up by name.

Output: data/kitchen/taxonomy/target_tree_kitchen_appliances.csv  (name, parent, kind, target_menu_node, display_name, url, placed_by)
  display_name : Target's own label for the node (last part of target_menu_node), when it differs from name.
                 Empty = Target calls it the same, or Target has no page for it.
  url          : Target's menu page. Empty = not on Target's site: a node WE added (shown as such in the app).
  kind       : root / group (a Target menu node that is not a product type) / type (one of the 124)
  placed_by  : labels = a labelled Target page's breadcrumb agrees with this spot
               name   = placed by name only (no labelled Target page): review these first
               hybrid-move = labels say Target's Parts & Accessories bucket; moved under its appliance on purpose
               label-conflict = labels point somewhere else: review

Usage:
    python3 scripts/build_tree.py                # needs DATABASE_URL (.env) for URLs + label check
Then review the CSV and load it:
    uv run python -m app.loaders.subcategories data/kitchen/taxonomy/target_tree_kitchen_appliances.csv target.com
"""
import csv
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent   # the repo
TAXONOMY_DIR = ROOT / "data" / "kitchen" / "taxonomy"
TYPES_CSV = TAXONOMY_DIR / "target_types_kitchen_appliances.csv"
OUT_CSV = TAXONOMY_DIR / "target_tree_kitchen_appliances.csv"
ROOT_NAME = "Kitchen Appliances"

# node -> (parent, target menu node it stands for or None).  Groups are Target menu nodes that aren't types.
GROUPS = {
    "Coffee & Espresso Makers": (ROOT_NAME, "Coffee & Espresso Makers"),
    "Coffee Grinders": (ROOT_NAME, "Coffee Grinders"),
    "Cooktops, Hot Plates & Burners": (ROOT_NAME, "Cooktops, Hot Plates & Burners"),
    "Electric Griddles, Grills & Skillets": (ROOT_NAME, "Electric Griddles, Grills & Skillets"),
    "Food Processors": (ROOT_NAME, "Food Processors"),
    "Freezers": (ROOT_NAME, "Freezers"),
    "Fryers": (ROOT_NAME, "Fryers"),
    "Kitchen Appliance Parts & Accessories": (ROOT_NAME, "Kitchen Appliance Parts & Accessories"),
    "Mixers & Attachments": (ROOT_NAME, "Mixers & Attachments"),
    "Pressure Cookers": (ROOT_NAME, "Pressure Cookers"),
    "Specialty Appliances & Treat Makers": (ROOT_NAME, "Specialty Appliances & Treat Makers"),
    "Warmers & Buffets": (ROOT_NAME, "Warmers & Buffets"),
    "Fondue Pots & Sets": ("Specialty Appliances & Treat Makers", "Specialty Appliances & Treat Makers > Fondue Pots & Sets"),
    "Ice Cream Makers": ("Specialty Appliances & Treat Makers", "Specialty Appliances & Treat Makers > Ice Cream Makers"),
    "Snow Cone & Shaved Ice Machines": ("Specialty Appliances & Treat Makers",
                                        "Specialty Appliances & Treat Makers > Snow Cone & Shaved Ice Machines"),
    "Specialty Appliances": ("Specialty Appliances & Treat Makers", "Specialty Appliances & Treat Makers > Specialty Appliances"),
}

CE, SP, SPA, GRILL = "Coffee & Espresso Makers", "Specialty Appliances & Treat Makers", "Specialty Appliances", \
    "Electric Griddles, Grills & Skillets"

# Types that keep our own name even though they stand in for a Target menu node with another label.
# Refrigerators: Target's menu page is called "Mini Fridges & Compact Refrigerators", which reads like
# a duplicate of the Mini Refrigerators type under it.
KEEP_OWN_NAME = {"Refrigerators"}

# type -> (parent, Target menu node this type stands in for, if any)
TYPES = {
    # ---- top level (the type is the Target menu node)
    "Blenders": (ROOT_NAME, "Blenders"),
    "Dehydrators": (ROOT_NAME, "Dehydrators"),
    "Electric Juicers": (ROOT_NAME, "Juicers"),
    "Electric Kettles": (ROOT_NAME, "Electric Tea Kettles"),
    "Electric Water Dispensers": (ROOT_NAME, "Water Coolers"),
    "Ice Makers": (ROOT_NAME, "Ice Makers"),
    "Microwave Ovens": (ROOT_NAME, "Microwave Ovens"),
    "Milk Frothers": (ROOT_NAME, "Milk Frothers & Steamers"),
    "Pizza Ovens": (ROOT_NAME, "Pizza Ovens"),
    "Refrigerators": (ROOT_NAME, "Mini Fridges & Compact Refrigerators"),
    "Rice Cookers and Steamers": (ROOT_NAME, "Rice Cookers"),
    "Slow Cookers and Roasters": (ROOT_NAME, "Slow Cookers & Roasters"),
    "Soda Makers": (ROOT_NAME, "Soda Makers & Carbonation"),
    "Sous-Vide Immersion Circulators": (ROOT_NAME, "Sous Vide Machines"),
    "Toaster Ovens": (ROOT_NAME, "Toaster Ovens"),
    "Toasters": (ROOT_NAME, "Toasters"),
    "Vacuum Sealers": (ROOT_NAME, "Vacuum Sealers & Accessories"),
    # ---- Blenders
    "Countertop Blender": ("Blenders", "Blenders > Countertop Blenders"),
    "Personal Blender": ("Blenders", "Blenders > Personal Blenders"),
    "Hand Immersion Blenders": ("Blenders", "Blenders > Immersion Blenders"),
    "Milkshake Blenders": ("Blenders", None),
    "Blender System": ("Blenders", None),
    "Blender Parts and Accessories": ("Blenders", None),
    # ---- Coffee & Espresso Makers
    "Cold Brew Coffee Makers": (CE, "Coffee & Espresso Makers > Cold Brew Coffee Makers"),
    "Combination Espresso and Coffee Makers": (CE, "Coffee & Espresso Makers > Combination Coffee & Espresso Machines"),
    "Drip Coffee Makers": (CE, "Coffee & Espresso Makers > Drip Coffee Makers"),
    "Espresso Makers": (CE, "Coffee & Espresso Makers > Espresso Machines"),
    "French Press Coffee Makers": (CE, "Coffee & Espresso Makers > French Presses"),
    "Coffee Percolators": (CE, "Coffee & Espresso Makers > Percolators"),
    "Pour Over Coffee Makers": (CE, "Coffee & Espresso Makers > Pour Over Coffee Makers"),
    "Single Serve Coffee Makers": (CE, "Coffee & Espresso Makers > Single-Serve Brewers"),
    "Stovetop Coffee Makers": (CE, "Coffee & Espresso Makers > Stovetop Coffee Makers"),
    "Coffee Urns": (CE, None),
    "Automatic Espresso Makers": ("Espresso Makers", None),
    "Manual Espresso Makers": ("Espresso Makers", None),
    "Semi-Automatic Espresso Makers": ("Espresso Makers", None),
    "Super-Automatic Espresso Makers": ("Espresso Makers", None),
    "Electric Coffee Grinders": ("Coffee Grinders", None),
    "Manual Coffee Grinders": ("Coffee Grinders", None),
    # ---- Cooktops, Hot Plates & Burners
    "Cooktops": ("Cooktops, Hot Plates & Burners", None),
    "Hot Plates": ("Cooktops, Hot Plates & Burners", None),
    "Burners": ("Cooktops, Hot Plates & Burners", None),
    "Cooktop and Oven Accessories": ("Cooktops", None),
    "Oven Liner": ("Cooktop and Oven Accessories", None),
    "Range Top Drip Pans": ("Cooktop and Oven Accessories", None),
    # ---- Electric Griddles, Grills & Skillets
    "Griddles": (GRILL, None),
    "Crepe Griddles": ("Griddles", None),
    "Indoor Grills": (GRILL, None),
    "Grill Plates": ("Indoor Grills", None),
    "Raclette Grills": ("Indoor Grills", None),
    "Electric Skillets": (GRILL, None),
    "Electric Woks": (GRILL, None),
    "Hot Dog Grills": (GRILL, None),
    "Sandwich Makers": (GRILL, None),
    "Panini Presses": ("Sandwich Makers", None),
    "Quesadilla Makers": ("Sandwich Makers", None),
    # ---- Food Processors
    "Full-Size Food Processors": ("Food Processors", None),
    "Mini Food Processors": ("Food Processors", None),
    "Food Choppers": ("Food Processors", None),
    # ---- Freezers
    "Chest Freezers": ("Freezers", None),
    "Upright Freezers": ("Freezers", None),
    # ---- Fryers (accessories under their appliance)
    "Air Fryers": ("Fryers", "Fryers > Air Fryers"),
    "Air Fryer Inserts": ("Air Fryers", None),
    "Deep Fryers": ("Fryers", "Fryers > Deep Fryers"),
    "Fry Baskets": ("Deep Fryers", None),
    # ---- Mixers & Attachments
    "Hand Mixers": ("Mixers & Attachments", "Mixers & Attachments > Hand Mixers"),
    "Stand Mixers": ("Mixers & Attachments", "Mixers & Attachments > Stand Mixers"),
    "Stand Mixer Parts and Accessories": ("Stand Mixers", "Mixers & Attachments > Mixer Attachments & Accessories"),
    # ---- Pressure Cookers
    "Electric Pressure Cookers": ("Pressure Cookers", None),
    "Electric Multi Cookers": ("Pressure Cookers", None),
    "Pressure Cooker Inserts": ("Electric Pressure Cookers", None),
    "Pressure Cooker Sealing Rings": ("Electric Pressure Cookers", None),
    "Pressure Gauges": ("Electric Pressure Cookers", None),
    # ---- Refrigerators (Target's "Mini Fridges & Compact Refrigerators")
    "Mini Refrigerators": ("Refrigerators", None),
    "Beverage Refrigerators": ("Refrigerators", None),
    "Wine Refrigerators": ("Refrigerators", None),
    "Keg Refrigerators": ("Refrigerators", None),
    "Freezerless Refrigerators": ("Refrigerators", None),
    "Portable Refrigerators": ("Refrigerators", None),
    "Refrigeration Cases": ("Refrigerators", None),
    "Refrigerator Freezers Parts and Accessories": ("Refrigerators", None),
    # ---- Specialty Appliances & Treat Makers
    "Breadmakers": (SP, "Specialty Appliances & Treat Makers > Bread Makers"),
    "Beverage and Chocolate Fountains": (SP, "Specialty Appliances & Treat Makers > Chocolate Fountains"),
    "Cotton Candy Makers": (SP, "Specialty Appliances & Treat Makers > Cotton Candy Machines"),
    "Electric Egg Cookers": (SP, "Specialty Appliances & Treat Makers > Electric Egg Cookers"),
    "Frozen Drink Makers": (SP, "Specialty Appliances & Treat Makers > Frozen Drink Makers"),
    "Popcorn Poppers": (SP, "Specialty Appliances & Treat Makers > Popcorn Makers"),
    "Smore Makers": (SP, "Specialty Appliances & Treat Makers > S’mores Makers"),
    "Waffle Makers": (SP, "Specialty Appliances & Treat Makers > Waffle Makers"),
    "Drink Makers": (SP, None),
    "Cocktail Drink Makers": ("Drink Makers", None),
    "Electric Ice Tea Makers": ("Drink Makers", None),
    "Electric Fondue Sets": ("Fondue Pots & Sets", None),
    "Non-Electric Fondue Sets": ("Fondue Pots & Sets", None),
    "Electric Ice Cream Makers": ("Ice Cream Makers", None),
    "Manual Ice Cream Makers": ("Ice Cream Makers", None),
    "Electric Popcorn Poppers": ("Popcorn Poppers", None),
    "Microwave Popcorn Poppers": ("Popcorn Poppers", None),
    "Stovetop Popcorn Poppers": ("Popcorn Poppers", None),
    "Snow Cone Makers": ("Snow Cone & Shaved Ice Machines", None),
    "Ice Shavers and Crushers": ("Snow Cone & Shaved Ice Machines", None),
    "Food Makers": (SPA, None),
    "Alternative Milk Makers": (SPA, None),
    "Electric Food Slicers": (SPA, None),
    "Electric Hot Pots": (SPA, None),
    "Meat Grinders": (SPA, None),
    "Poultry Processors": (SPA, None),
    "Rotisserie Ovens": (SPA, None),
    "Salad Dressing Maker": (SPA, None),
    "Specialty Cake Makers": (SPA, None),
    "Yogurt Makers": (SPA, None),
    # ---- the rest: accessories under their appliance
    "Accessory Kits": ("Kitchen Appliance Parts & Accessories", None),
    "Carbon Dioxide Cartridges": ("Soda Makers", None),
    "Ice and Cold Drink Maker Parts and Accessories": ("Ice Makers", None),
    "Microwave Oven Parts and Accessories": ("Microwave Ovens", None),
    "Multifunction Toasters": ("Toasters", None),
    "Toaster Parts and Accessories": ("Toasters", None),
    "Steamer Baskets": ("Rice Cookers and Steamers", None),
    "Sous Vide Container": ("Sous-Vide Immersion Circulators", None),
    "Vacuum Sealer Accessories": ("Vacuum Sealers", "Vacuum Sealers & Accessories > Vacuum Sealer Accessories"),
    "Vacuum Sealer Bags": ("Vacuum Sealers", None),
    "Vacuum Sealer Rolls": ("Vacuum Sealers", None),
    "Chafing and Buffet Warmers": ("Warmers & Buffets", None),
    "Warming Trays": ("Warmers & Buffets", None),
}

MENU_SQL = """SELECT array_to_string(breadcrumb[4:], ' > '), url FROM pages p JOIN sites s ON s.id = p.site_id
WHERE s.domain_name = 'target.com' AND breadcrumb[3] = 'Kitchen Appliances'"""

# For each type: the Target menu nodes (breadcrumb below Kitchen Appliances) of the Target pages labelled with it.
LABEL_SQL = """SELECT c.name, array_to_string(p.breadcrumb[4:], ' > ') FROM subcategories c
JOIN page_subcategories ps ON ps.subcategory_id = c.id JOIN pages p ON p.id = ps.page_id JOIN sites s ON s.id = p.site_id
WHERE s.domain_name = 'target.com' AND p.breadcrumb[3] = 'Kitchen Appliances' AND cardinality(p.breadcrumb) > 3
  AND (ps.source = 'ai' OR ps.grade >= 2)"""


def psql(sql):
    env = (ROOT / ".env").read_text()
    url = next(l.split("=", 1)[1].strip() for l in env.splitlines() if l.startswith("DATABASE_URL="))
    out = subprocess.run(["psql", url, "-AtF", "\t", "-c", sql], capture_output=True, text=True, check=True).stdout
    return [line.split("\t") for line in out.splitlines() if line]


def ancestors(name, parent_of):
    while name in parent_of:
        name = parent_of[name]
        yield name


def main():
    types = [r["product_type"].strip() for r in csv.DictReader(open(TYPES_CSV, encoding="utf-8"))]
    problems = []
    if set(types) != set(TYPES):
        problems.append(f"types missing from the tree: {sorted(set(types) - set(TYPES))}")
        problems.append(f"tree has unknown types: {sorted(set(TYPES) - set(types))}")
    clash = set(GROUPS) & set(TYPES)
    if clash:
        problems.append(f"group names clash with type names: {sorted(clash)}")
    parent_of = {n: p for n, (p, _m) in {**GROUPS, **TYPES}.items()}
    for n, p in parent_of.items():
        if p != ROOT_NAME and p not in parent_of:
            problems.append(f"{n!r}: unknown parent {p!r}")
    for n in parent_of:                                  # cycle check
        seen = {n}
        for a in ancestors(n, parent_of):
            if a in seen:
                problems.append(f"cycle at {n!r}")
                break
            seen.add(a)
    if problems:
        sys.exit("Tree is broken:\n  " + "\n  ".join(problems))

    menu_url = dict(psql(MENU_SQL))
    labelled = {}
    for name, crumb in psql(LABEL_SQL):
        labelled.setdefault(name, set()).add(crumb)

    menu_of = {n: m for n, (_p, m) in {**GROUPS, **TYPES}.items() if m}
    for n, m in menu_of.items():
        if m not in menu_url:
            sys.exit(f"{n!r}: Target menu node {m!r} not found in the crawl")
    used = set(menu_of.values())
    unused_menu = sorted(m for m in menu_url if m and m not in used)

    def placed_by(name):
        if name not in labelled:
            return "name"
        # the menu nodes this spot stands for: its own and its ancestors'
        spot = {menu_of[a] for a in [name, *ancestors(name, parent_of)] if a in menu_of}
        hits = labelled[name]
        if hits & spot or any(h.split(" > ")[0] in {s.split(" > ")[0] for s in spot} for h in hits):
            return "labels"
        if hits == {"Kitchen Appliance Parts & Accessories"}:
            return "hybrid-move"       # on purpose: the accessory moves from Target's bucket to its appliance
        return "label-conflict"

    rows = [{"name": ROOT_NAME, "parent": "", "kind": "root", "target_menu_node": "", "display_name": "",
             "url": menu_url.get("", ""), "placed_by": ""}]

    def walk(parent):
        for n in sorted(k for k, p in parent_of.items() if p == parent):
            m = menu_of.get(n, "")
            label = m.split(" > ")[-1] if m and n not in KEEP_OWN_NAME else ""
            rows.append({"name": n, "parent": parent, "kind": "type" if n in TYPES else "group",
                         "target_menu_node": m, "display_name": label if label != n else "",
                         "url": menu_url[m] if m else "",
                         "placed_by": placed_by(n) if n in TYPES else ""})
            walk(n)
    walk(ROOT_NAME)

    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

    kinds = [r["kind"] for r in rows]
    by = [r["placed_by"] for r in rows if r["kind"] == "type"]
    depth = max(sum(1 for _ in ancestors(n, parent_of)) for n in parent_of)
    print(f"wrote {OUT_CSV.name}: {len(rows)} nodes ({kinds.count('group')} groups, {kinds.count('type')} types), "
          f"{depth} levels below the root")
    print(f"placed by labels {by.count('labels')}, hybrid moves {by.count('hybrid-move')}, "
          f"by name {by.count('name')}, label conflicts {by.count('label-conflict')}")
    for r in rows:
        if r["placed_by"] == "label-conflict":
            print(f"  conflict: {r['name']} -> {r['parent']}   labels say {sorted(labelled[r['name']])}")
    print(f"Target menu nodes not used ({len(unused_menu)}): {unused_menu}")


if __name__ == "__main__":
    main()

"""
API tests against a REAL, loaded database (DATABASE_URL). They read data and only write plan items,
which they delete again. Run: pytest -q
"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import engine
from app.main import app
from app.routers.subcategories import MIN_TRAFFIC, ranking_status
from app.schemas import KeywordSummary

client = TestClient(app)


def _first_project():
    with engine.connect() as conn:
        return conn.execute(text("SELECT id FROM projects ORDER BY id LIMIT 1")).scalar()


PROJECT = _first_project()
needs_data = pytest.mark.skipif(PROJECT is None, reason="no project loaded (run loaders + seeds first)")


def _has_keywords():
    with engine.connect() as conn:
        return conn.execute(text("SELECT EXISTS (SELECT 1 FROM keyword_subcategories)")).scalar()


# Baby has no keyword data yet: keyword tests skip until app.loaders.keywords has run.
needs_keywords = pytest.mark.skipif(PROJECT is None or not _has_keywords(), reason="no keyword data loaded")


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_unknown_project_is_404():
    assert client.get("/projects/999999").status_code == 404


@needs_data
def test_subcategory_tree_lists_every_site_for_every_subcategory():
    project = client.get(f"/projects/{PROJECT}").json()
    n_sites = 1 + len(project["competitors"])
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    assert tree[0]["level"] == 0 and tree[0]["parent_id"] is None
    assert all(len(c["coverage"]) == n_sites for c in tree)
    # client_has_page must agree with the client's coverage row
    for c in tree:
        client_row = next(s for s in c["coverage"] if s["role"] == "client")
        assert c["client_has_page"] == (client_row["pages"] > 0)


def test_status_compares_traffic_with_the_best_competitor():
    ks = KeywordSummary()
    assert ranking_status(500, [400, 100], ks) == "performing"
    assert ranking_status(500, [500], ks) == "performing"          # the client wins ties
    assert ranking_status(50, [], ks) == "performing"              # no competitor page to trail
    assert ranking_status(50, [400], ks) == "potential"
    assert ranking_status(MIN_TRAFFIC - 1, [400], ks) == "not-ranking"
    assert ranking_status(0, [], ks) == "not-ranking"
    assert ranking_status(None, [400], ks) == "gap"
    assert ranking_status(None, [], KeywordSummary(gap_keywords=3)) == "gap"
    assert ranking_status(None, [], ks) is None


@needs_data
def test_status_agrees_with_the_numbers_shown():
    """Every node, product types included, is judged on the rolled-up traffic the screens show beside its pill."""
    for c in client.get(f"/projects/{PROJECT}/subcategories").json():
        if c["client_has_page"]:
            mine = next(s["traffic"] for s in c["coverage"] if s["role"] == "client")
            others = [s["traffic"] for s in c["coverage"] if s["role"] == "competitor" and s["pages"]]
            expected = ("not-ranking" if mine < MIN_TRAFFIC
                        else "performing" if mine >= max(others, default=0) else "potential")
            assert c["status"] == expected, c["name"]
        else:
            assert c["status"] in ("gap", None), c["name"]


@needs_data
def test_status_agrees_with_content_gap_suggestions():
    """The rules job suggests a page where the client has none of its own, so those nodes must show as gaps,
    even when the client has a page further down (Refrigerators vs Target's mini-fridge page)."""
    tree = {c["id"]: c for c in client.get(f"/projects/{PROJECT}/subcategories").json()}
    recs = client.get(f"/projects/{PROJECT}/recommendations").json()
    for r in recs:
        if r["rec_type"] == "content_gap":
            assert tree[r["subcategory"]["id"]]["status"] == "gap", r["subcategory"]["name"]


@needs_keywords
def test_subcategory_detail_agrees_with_the_tree():
    project = client.get(f"/projects/{PROJECT}").json()
    node = next(c for c in client.get(f"/projects/{PROJECT}/subcategories").json() if c["keywords"]["keywords"])
    detail = client.get(f"/projects/{PROJECT}/subcategories/{node['id']}").json()
    assert detail["status"] == node["status"]
    assert detail["keywords"] == node["keywords"]
    assert [p["site_id"] for p in detail["positions"]] == [project["client"]["id"], *(s["id"] for s in project["competitors"])]
    client_positions = detail["positions"][0]
    assert client_positions["keywords_ranked"] == node["keywords"]["client_ranked"]
    for p in detail["positions"]:
        assert (p["avg_position"] is None) == (p["keywords_ranked"] == 0)


@needs_keywords
def test_keywords_carry_serp_features():
    page = client.get(f"/projects/{PROJECT}/keywords", params={"limit": 50}).json()
    assert all(isinstance(r["serp_features"], list) for r in page["items"])
    assert any(r["serp_features"] for r in page["items"])


@needs_data
def test_subcategory_outside_project_is_404():
    assert client.get(f"/projects/{PROJECT}/subcategories/999999").status_code == 404


@needs_keywords
def test_gap_keywords_really_are_gaps():
    project = client.get(f"/projects/{PROJECT}").json()
    client_site = project["client"]["id"]
    page = client.get(f"/projects/{PROJECT}/keywords", params={"only_gaps": True, "limit": 100}).json()
    for row in page["items"]:
        sites = {p["site_id"] for p in row["positions"]}
        assert client_site not in sites and sites, row["keyword"]


@needs_data
def test_plan_item_from_recommendation_round_trip():
    recs = client.get(f"/projects/{PROJECT}/recommendations").json()
    rec = next((r for r in recs if not r["in_plan"]), None)
    if rec is None:
        pytest.skip("every current recommendation is already in the plan")

    created = client.post(f"/projects/{PROJECT}/plan-items", json={"recommendation_id": rec["id"]})
    assert created.status_code == 201, created.text
    item = created.json()
    try:
        assert item["action_type"] == rec["action_type"] and item["status"] == "todo"
        # in_plan is derived, so it flips without anyone storing it
        assert next(r for r in client.get(f"/projects/{PROJECT}/recommendations").json()
                    if r["id"] == rec["id"])["in_plan"] is True
        # adding the same thing twice -> 409 from the UNIQUE constraint
        assert client.post(f"/projects/{PROJECT}/plan-items",
                           json={"recommendation_id": rec["id"]}).status_code == 409
        patched = client.patch(f"/plan-items/{item['id']}", json={"status": "in_progress", "owner": "Swayam"})
        assert patched.json()["status"] == "in_progress" and patched.json()["owner"] == "Swayam"
    finally:
        assert client.delete(f"/plan-items/{item['id']}").status_code == 204


@needs_data
def test_trigger_rejects_a_competitor_page():
    """page_fix on a competitor's page must be refused by the database trigger -> 422."""
    with engine.connect() as conn:
        row = conn.execute(text("""
            SELECT pp.page_id, pp.subcategory_id FROM project_pages pp
            WHERE pp.project_id = :p AND pp.role = 'competitor' LIMIT 1"""), {"p": PROJECT}).first()
    if row is None:
        pytest.skip("no competitor pages")
    r = client.post(f"/projects/{PROJECT}/plan-items", json={
        "action_type": "page_fix", "subcategory_id": row.subcategory_id, "page_id": row.page_id,
        "recommendation": "should be refused"})
    assert r.status_code == 422 and "not a page of the client" in r.json()["detail"]


def _has_site_stats():
    with engine.connect() as conn:
        return conn.execute(text("SELECT EXISTS (SELECT 1 FROM site_stats)")).scalar()


needs_site_stats = pytest.mark.skipif(PROJECT is None or not _has_site_stats(),
                                      reason="no site_stats loaded (app.loaders.site_sheet or app.loaders.site_stats)")


@needs_site_stats
def test_overview_matches_the_frontend_tiles_and_chart():
    o = client.get(f"/projects/{PROJECT}/overview").json()
    assert o["role"] == "client"
    # same tiles, same order as design/apps/web/src/mocks/overview.ts
    assert [k["label"] for k in o["kpis"]] == [
        "Total traffic", "Authority score", "Ranking pages", "Category pages",
        "Organic keywords", "Paid keywords", "Backlinks", "Referring domains"]
    t = o["traffic"]
    assert len(t["months"]) == len(t["total"]) <= 24
    assert t["months"] == sorted(t["months"]) and t["months"][-1] == o["month"]
    total = next(k for k in o["kpis"] if k["key"] == "total_traffic")
    assert total["value"] == t["total"][-1] and total["history"] == t["total"]
    # the organic/paid split comes as a whole or not at all, and adds up to the total
    assert (t["organic"] is None) == (t["paid"] is None) == (not total["split"]) == (o["traffic_split"] is None)
    if t["organic"] is not None:
        assert len(t["organic"]) == len(t["paid"]) == len(t["months"])
        assert t["total"] == [a + b for a, b in zip(t["organic"], t["paid"])]
        assert abs(o["traffic_split"]["organic"] + o["traffic_split"]["paid"] - 100) < 0.11
    # each tile's chart history lines up with the chart's months, and ends at the tile's value
    for k in o["kpis"]:
        if k["history"] is not None:
            assert len(k["history"]) == len(t["months"]), k["key"]
            assert k["history"][-1] == k["value"], k["key"]
    # % change only on the tiles the design shows one on
    assert {k["key"] for k in o["kpis"] if k["change"]} <= {"total_traffic", "organic_keywords", "paid_keywords"}
    assert next(k for k in o["kpis"] if k["key"] == "authority_score")["change_unit"] == "points"


def _sheet_loaded():
    with engine.connect() as conn:
        return conn.execute(text("SELECT EXISTS (SELECT 1 FROM site_stats WHERE domain_rating IS NOT NULL)")).scalar()


@pytest.mark.skipif(PROJECT is None or not _sheet_loaded(), reason="no site sheet loaded (app.loaders.site_sheet)")
def test_overview_fills_every_tile_from_the_site_sheet():
    o = client.get(f"/projects/{PROJECT}/overview").json()
    assert all(k["value"] is not None and k["history"] is not None for k in o["kpis"]), \
        [k["key"] for k in o["kpis"] if k["value"] is None or k["history"] is None]
    # the sheet has no organic/paid split: one total line, no split bar
    assert o["traffic_split"] is None and o["traffic"]["organic"] is None
    assert 0 <= next(k for k in o["kpis"] if k["key"] == "authority_score")["value"] <= 100


@needs_site_stats
def test_overview_range_and_site_checks():
    assert len(client.get(f"/projects/{PROJECT}/overview?months=6").json()["traffic"]["months"]) <= 6
    assert client.get(f"/projects/{PROJECT}/overview?site_id=999999").status_code == 404
    project = client.get(f"/projects/{PROJECT}").json()
    for s in project["competitors"]:
        r = client.get(f"/projects/{PROJECT}/overview?site_id={s['id']}")
        assert r.status_code in (200, 404)          # 404 only when that site has no site_stats yet
        if r.status_code == 200:
            assert r.json()["role"] == "competitor"


@needs_data
def test_tree_numbers_roll_up_from_children():
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    by_parent = {}
    for n in tree:
        by_parent.setdefault(n["parent_id"], []).append(n)

    def pages(n):
        return sum(s["pages"] for s in n["coverage"])

    for n in tree:
        kids = by_parent.get(n["id"], [])
        assert n["child_count"] == len(kids), n["name"]
        for k in kids:      # a node covers its whole subtree, so no child can beat its parent
            assert pages(k) <= pages(n) and k["keywords"]["keywords"] <= n["keywords"]["keywords"], (n["name"], k["name"])
    root = by_parent[None][0]
    assert root["keywords"]["keywords"] == client.get(f"/projects/{PROJECT}/keywords").json()["total"]


@needs_data
def test_detail_and_keywords_include_the_subtree():
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    parent = next((n for n in tree if n["child_count"] and n["level"] > 0 and n["keywords"]["keywords"]), None)
    if parent is None:
        pytest.skip("flat tree")
    d = client.get(f"/projects/{PROJECT}/subcategories/{parent['id']}").json()
    assert d["keywords"] == parent["keywords"]
    assert len(d["children"]) == parent["child_count"]
    kw = client.get(f"/projects/{PROJECT}/keywords", params={"subcategory_id": parent["id"]}).json()
    assert kw["total"] == parent["keywords"]["keywords"]


@needs_data
def test_tree_nodes_say_how_they_compare_with_the_client_site():
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    assert all(n["display_name"] for n in tree)
    assert {n["placement"] for n in tree} <= {"same", "moved", "added"}
    root = next(n for n in tree if n["parent_id"] is None)
    assert root["placement"] == "same"
    d = client.get(f"/projects/{PROJECT}/subcategories/{tree[-1]['id']}").json()
    assert d["display_name"] == tree[-1]["display_name"] and d["placement"] == tree[-1]["placement"]
    assert all((n["placement"] == "added") == (n["source"] != "client_site") for n in tree)
    assert d["source"] == tree[-1]["source"]


@needs_data
def test_page_rows_cover_the_subtree_once_per_topic():
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    project = client.get(f"/projects/{PROJECT}").json()
    site_ids = [project["client"]["id"], *(c["id"] for c in project["competitors"])]
    root = next(n for n in tree if n["level"] == 0)
    rows = client.get(f"/projects/{PROJECT}/subcategories/{root['id']}/page-rows").json()
    assert rows, "the root's subtree should have rows"
    in_tree = {n["id"]: n for n in tree}
    keys = [r["key"] for r in rows]
    assert len(keys) == len(set(keys))                                # one row per topic
    own_rows = [r["subcategory"]["id"] for r in rows if r["topic"] is None]
    assert len(own_rows) == len(set(own_rows))                        # one own row per node
    for r in rows:
        assert r["subcategory"]["id"] in in_tree
        assert r["key"] == (str(r["subcategory"]["id"]) if r["topic"] is None
                            else f"{r['subcategory']['id']}:{r['topic']['key']}")
        assert r["status"] in ("performing", "potential", "not-ranking", "gap")
        assert [c["site_id"] for c in r["cells"]] == site_ids         # every site, client first
        for c in r["cells"]:
            assert (c["page_id"] is None) == (c["pages"] == 0)
            if c["traffic"] is not None:
                assert c["row_traffic"] >= c["traffic"]               # the shown page is one of the row's pages
        if r["status"] == "gap":                                      # a content gap has no client page
            assert r["cells"][0]["page_id"] is None
    # every page of the subtree is in exactly one row: the rows' pages add up to the tree's count
    for i, s in enumerate(site_ids):
        tile = next(c for c in root["coverage"] if c["site_id"] == s)["pages"]
        assert sum(r["cells"][i]["pages"] for r in rows) == tile
    # a leaf's rows are its own row and its topics
    leaf = next(n for n in tree if n["child_count"] == 0 and n["id"] in own_rows)
    leaf_rows = client.get(f"/projects/{PROJECT}/subcategories/{leaf['id']}/page-rows").json()
    assert {r["subcategory"]["id"] for r in leaf_rows} == {leaf["id"]}
    assert leaf_rows[0]["topic"] is None
    assert client.get(f"/projects/{PROJECT}/subcategories/999999/page-rows").status_code == 404


@needs_data
def test_page_row_status_agrees_with_its_cells():
    """Every product type's group is judged on the same main pages its row shows (Stand Mixers once sat under
    Ranking potential while its own cells said Target leads)."""
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    root = next(n for n in tree if n["level"] == 0)
    rows = client.get(f"/projects/{PROJECT}/subcategories/{root['id']}/page-rows").json()
    for r in rows:
        mine, *others = r["cells"]
        competitors = [c["traffic"] or 0 for c in others if c["page_id"] is not None]
        status = ranking_status(None if mine["page_id"] is None else mine["traffic"] or 0, competitors,
                                KeywordSummary())
        if status is None:            # no page anywhere: a gap only through keywords
            assert r["status"] == "gap", r["subcategory"]["name"]
        else:
            assert r["status"] == status, r["subcategory"]["name"]


def test_min_traffic_matches_the_frontend():
    """The frontend shows the same threshold in its copy and cell states (design/.../domain/compare.ts)."""
    from pathlib import Path
    import re
    ts = Path(__file__).parents[1] / "design/apps/web/src/domain/compare.ts"
    match = re.search(r"export const MIN_TRAFFIC = (\d+);", ts.read_text())
    assert match and int(match.group(1)) == MIN_TRAFFIC


@needs_site_stats
def test_competitors_carry_whole_site_traffic():
    sites = client.get(f"/projects/{PROJECT}/competitors").json()
    project = client.get(f"/projects/{PROJECT}").json()
    assert [s["site"]["id"] for s in sites] == [project["client"]["id"], *(c["id"] for c in project["competitors"])]
    overview = client.get(f"/projects/{PROJECT}/overview").json()
    client_row = sites[0]
    # the same latest month, traffic and ranking pages as the Overview
    assert client_row["stats_month"] == overview["month"]
    assert client_row["total_traffic"] == overview["traffic"]["total"][-1]
    if overview["traffic"]["organic"] is not None:
        assert client_row["organic_traffic"] == overview["traffic"]["organic"][-1]
    tile = next(k for k in overview["kpis"] if k["key"] == "ranking_pages")
    assert client_row["ranking_pages"] == tile["value"]


# ---------------------------------------------------------------- Baby data (mapping pipeline)

def _has_product_types():
    with engine.connect() as conn:
        return conn.execute(text("SELECT EXISTS (SELECT 1 FROM subcategories WHERE product_type_id IS NOT NULL)")).scalar()


needs_baby = pytest.mark.skipif(PROJECT is None or not _has_product_types(), reason="no Baby taxonomy loaded")


@needs_baby
def test_product_types_are_the_leaves():
    """In the taxonomy (client_site nodes) the product types are the leaves. Proposals hang under any node and
    have neither a type id nor a code."""
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    taxonomy_parents = {n["parent_id"] for n in tree if n["source"] == "client_site"}
    for n in tree:
        if n["source"] == "client_site":
            assert (n["product_type_id"] is not None) == (n["id"] not in taxonomy_parents), n["name"]
            assert n["code"], n["name"]
        else:
            assert n["product_type_id"] is None and n["code"] is None and n["placement"] == "added", n["name"]


@needs_baby
def test_collections_never_outnumber_pages():
    for n in client.get(f"/projects/{PROJECT}/subcategories").json():
        for s in n["coverage"]:
            assert 0 <= s["collections"] <= s["pages"], n["name"]
            assert (s["collections"] == 0) == (s["pages"] == 0), n["name"]


@needs_baby
def test_ranking_pages_are_the_pages_with_traffic():
    for n in client.get(f"/projects/{PROJECT}/subcategories").json():
        for s in n["coverage"]:
            assert 0 <= s["ranking_pages"] <= s["pages"], n["name"]
            assert (s["ranking_pages"] == 0) == (s["traffic"] == 0), n["name"]


@needs_baby
def test_category_spans_never_add_to_rollups():
    """A multi-category page counts once, at the root; its spans (non-primary rows) must not reach any rollup."""
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    root = next(n for n in tree if n["parent_id"] is None)
    with engine.connect() as conn:
        primary = dict(conn.execute(text("""
            SELECT site_id, count(DISTINCT page_id) FROM project_pages
            WHERE project_id = :p AND source = 'ai' AND is_primary GROUP BY site_id"""), {"p": PROJECT}).all())
    assert {s["site_id"]: s["pages"] for s in root["coverage"]} == {k: primary.get(k, 0) for k in
                                                                   (s["site_id"] for s in root["coverage"])}
    kids = [n for n in tree if n["parent_id"] == root["id"]]
    for site in root["coverage"]:
        under = sum(next(c["pages"] for c in k["coverage"] if c["site_id"] == site["site_id"]) for k in kids)
        assert under <= site["pages"]


@needs_baby
def test_main_page_is_the_unfiltered_one():
    """Each site's suggested page (first in the detail) is unfiltered whenever the site has an unfiltered page."""
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    leaves = [n for n in tree if n["product_type_id"] and any(c["pages"] > 1 for c in n["coverage"])][:25]
    for n in leaves:
        pages = [p for p in client.get(f"/projects/{PROJECT}/subcategories/{n['id']}").json()["pages"]
                 if p["is_primary"] and p["subcategory"]["id"] == n["id"]]
        for site in {p["site_id"] for p in pages}:
            mine = [p for p in pages if p["site_id"] == site]
            if any(p["is_filtered"] is False for p in mine):
                assert mine[0]["is_filtered"] is False, (n["name"], site)


@needs_baby
def test_proposed_subcategories_are_added_nodes_with_a_new_page_suggestion():
    tree = {n["id"]: n for n in client.get(f"/projects/{PROJECT}/subcategories").json()}
    taxonomy = {n["name"].lower() for n in tree.values() if n["source"] == "client_site"}
    recs = [r for r in client.get(f"/projects/{PROJECT}/recommendations").json()
            if r["rec_type"] == "proposed_subcategory"]
    assert recs, "the rules job should have proposed something"
    for r in recs:
        node = tree[r["subcategory"]["id"]]
        assert node["placement"] == "added" and node["name"].lower() not in taxonomy
        assert r["action_type"] == "new_page" and r["proposed_name"] is None
        assert node["status"] == "gap" and not node["client_has_page"]
    # content gaps are never on proposals (they get proposed_subcategory instead)
    for r in client.get(f"/projects/{PROJECT}/recommendations").json():
        if r["rec_type"] == "content_gap":
            assert tree[r["subcategory"]["id"]]["source"] == "client_site"


@needs_baby
def test_proposals_list_matches_the_tree():
    tree = {n["id"]: n for n in client.get(f"/projects/{PROJECT}/subcategories").json()}
    proposals = client.get(f"/projects/{PROJECT}/proposals").json()
    assert {p["id"] for p in proposals} == {n["id"] for n in tree.values() if n["placement"] == "added"}
    site_ids = [s["site_id"] for s in tree[next(iter(tree))]["coverage"]]
    for p in proposals:
        n = tree[p["id"]]
        assert p["parent"]["id"] == n["parent_id"] and p["state"] in ("proposed", "accepted")
        assert [s["site_id"] for s in p["sites"]] == site_ids
        assert {s["site_id"]: s["pages"] for s in p["sites"]} == {c["site_id"]: c["pages"] for c in n["coverage"]}


def _open_proposal():
    proposals = [p for p in client.get(f"/projects/{PROJECT}/proposals").json() if p["state"] == "proposed"]
    if not proposals:
        pytest.skip("no open proposal to try")
    return proposals[0]


@needs_baby
def test_accepting_a_proposal_puts_it_in_the_plan():
    p = _open_proposal()
    accepted = client.post(f"/projects/{PROJECT}/proposals/{p['id']}/accept")
    assert accepted.status_code == 200 and accepted.json()["state"] == "accepted"
    item_id = accepted.json()["plan_item_id"]
    try:
        assert client.post(f"/projects/{PROJECT}/proposals/{p['id']}/accept").json()["plan_item_id"] == item_id
        item = next(i for i in client.get(f"/projects/{PROJECT}/plan-items").json() if i["id"] == item_id)
        assert item["action_type"] == "new_page" and item["subcategory_id"] == p["id"]
        if p["recommendation_id"]:
            rec = next(r for r in client.get(f"/projects/{PROJECT}/recommendations").json()
                       if r["id"] == p["recommendation_id"])
            assert rec["in_plan"] is True            # the same item as "Add to plan" on the recommendation
            assert client.post(f"/projects/{PROJECT}/plan-items",
                               json={"recommendation_id": rec["id"]}).status_code == 409
        # in the plan: the database refuses to dismiss it
        refused = client.post(f"/projects/{PROJECT}/proposals/{p['id']}/dismiss")
        assert refused.status_code == 422 and "action plan" in refused.json()["detail"]
    finally:
        assert client.delete(f"/plan-items/{item_id}").status_code == 204
    assert client.get(f"/projects/{PROJECT}/proposals").json()[0]["state"] in ("proposed", "accepted")


@needs_baby
def test_dismissing_a_proposal_takes_it_out_of_the_tree_and_restore_brings_it_back():
    p = _open_proposal()
    before = {n["id"]: n for n in client.get(f"/projects/{PROJECT}/subcategories").json()}
    parent_before = before[p["parent"]["id"]]
    dismissed = client.post(f"/projects/{PROJECT}/proposals/{p['id']}/dismiss")
    try:
        assert dismissed.status_code == 200 and dismissed.json()["state"] == "dismissed"
        assert all(s["pages"] == 0 for s in dismissed.json()["sites"])       # its pages went back to the parent
        after = {n["id"]: n for n in client.get(f"/projects/{PROJECT}/subcategories").json()}
        assert p["id"] not in after
        assert after[p["parent"]["id"]]["coverage"] == parent_before["coverage"]   # rollups unchanged
        assert after[p["parent"]["id"]]["child_count"] == parent_before["child_count"] - 1
        assert client.get(f"/projects/{PROJECT}/subcategories/{p['id']}").status_code == 404
        assert p["id"] not in {x["id"] for x in client.get(f"/projects/{PROJECT}/proposals").json()}
        listed = client.get(f"/projects/{PROJECT}/proposals", params={"include_dismissed": True}).json()
        assert next(x for x in listed if x["id"] == p["id"])["state"] == "dismissed"
        # a dismissed proposal can't be planned, through either door
        assert client.post(f"/projects/{PROJECT}/proposals/{p['id']}/accept").status_code == 422
        assert client.post(f"/projects/{PROJECT}/plan-items", json={
            "action_type": "new_page", "subcategory_id": p["id"], "recommendation": "x"}).status_code == 422
        assert client.post(f"/projects/{PROJECT}/proposals/{p['id']}/dismiss").status_code == 200   # no-op
    finally:
        restored = client.post(f"/projects/{PROJECT}/proposals/{p['id']}/restore")
    assert restored.json()["state"] == "proposed"
    assert {s["site_id"]: s["pages"] for s in restored.json()["sites"]} == {s["site_id"]: s["pages"] for s in p["sites"]}
    again = {n["id"]: n for n in client.get(f"/projects/{PROJECT}/subcategories").json()}
    assert again[p["id"]]["coverage"] == before[p["id"]]["coverage"]


@needs_baby
def test_only_proposals_can_be_dismissed():
    root = client.get(f"/projects/{PROJECT}").json()["root_subcategory"]["id"]
    assert client.post(f"/projects/{PROJECT}/proposals/{root}/dismiss").status_code == 404
    with engine.connect() as conn:
        with pytest.raises(Exception, match="subcategories_only_proposals_dismissed"):
            conn.execute(text("UPDATE subcategories SET dismissed_at = now() WHERE id = :id"), {"id": root})
        conn.rollback()


@needs_baby
def test_proposing_again_adds_nothing():
    """Re-running the rules job never duplicates a proposal (nor revives a dismissed one)."""
    from app.proposals import MIN_TRAFFIC, PROPOSE_NODES_SQL
    with engine.connect() as conn:
        sql = PROPOSE_NODES_SQL.replace("%(project)s", ":project").replace("%(min_traffic)s", ":min_traffic")
        added = conn.execute(text(sql), {"project": PROJECT, "min_traffic": MIN_TRAFFIC}).rowcount
        conn.rollback()
    assert added == 0


MAPPING_COMPARE = (Path(__file__).parents[1] / "data" / "baby" / "workbooks"
                   / "output_compare" / "compare_node.csv")


@needs_baby
@pytest.mark.skipif(not MAPPING_COMPARE.exists(), reason="mapping workbook not in data/")
def test_rollups_match_the_mapping_workbook():
    """The client's per-node pages and traffic equal the pipeline's compare_node.csv, except on the few nodes the
    JSONL's later manual overrides touch (the workbook was built before them: 1 Target URL, ~50 Walmart URLs).
    Content gaps are exactly the workbook's gap_target nodes."""
    import csv
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    by_name = {n["name"]: n for n in tree}
    client_id = client.get(f"/projects/{PROJECT}").json()["client"]["id"]
    rows = list(csv.DictReader(MAPPING_COMPARE.open(encoding="utf-8")))
    differ = []
    for r in rows:
        n = by_name[r["sub_subcategory"] or r["subcategory"] or r["category"] or tree[0]["name"]]
        mine = next(c for c in n["coverage"] if c["site_id"] == client_id)
        if (mine["pages"], mine["traffic"]) != (int(r["T_pages_rollup"] or 0), round(float(r["T_traffic_rollup"] or 0))):
            differ.append(n["name"])
    assert len(differ) <= 5, differ
    gaps = {n["name"] for n in tree if n["status"] == "gap" and n["source"] == "client_site"}   # not proposals
    assert gaps == {r["sub_subcategory"] or r["subcategory"] or r["category"] for r in rows if r["gap_target"] == "True"}


@needs_baby
def test_page_rows_match_topics_across_sites():
    """Target's Graco filter of Booster Seats and Walmart's "Graco Car Booster Seats" page are one row, and
    Walmart's "Car Booster Seats" page is its Booster Seats page (the parent's words don't make a topic)."""
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    node = next(n for n in tree if n["name"] == "Booster Seats")
    rows = {r["key"]: r for r in client.get(f"/projects/{PROJECT}/subcategories/{node['id']}/page-rows").json()}
    graco = rows[f"{node['id']}:graco"]
    assert graco["topic"]["facet_type"] == "brand" and graco["title"] == "Graco Booster Seats"
    target, walmart = graco["cells"]
    assert target["is_filtered"] and target["url"].startswith("https://www.target.com/")
    assert walmart["url"].startswith("https://www.walmart.com/") and not walmart["is_filtered"]
    own = rows[str(node["id"])]
    assert own["cells"][1]["traffic"] == max(c["traffic"] or 0 for r in rows.values() for c in r["cells"][1:])

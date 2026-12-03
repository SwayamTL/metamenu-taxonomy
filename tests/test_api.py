"""
API tests against a REAL, loaded database (DATABASE_URL). They read data and only write plan items,
which they delete again. Run: pytest -q
"""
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


def _own_data_nodes():
    """Product types: nodes with their own keywords or AI labels (menu groups and the root have none)."""
    with engine.connect() as conn:
        return set(conn.execute(text("""
            SELECT subcategory_id FROM keyword_subcategories
            UNION SELECT subcategory_id FROM page_subcategories WHERE source = 'ai'""")).scalars())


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
def test_menu_group_status_follows_its_subtree():
    own = _own_data_nodes()
    for c in client.get(f"/projects/{PROJECT}/subcategories").json():
        if c["id"] in own:
            continue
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


@needs_data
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


@needs_data
def test_keywords_carry_serp_features():
    page = client.get(f"/projects/{PROJECT}/keywords", params={"limit": 50}).json()
    assert all(isinstance(r["serp_features"], list) for r in page["items"])
    assert any(r["serp_features"] for r in page["items"])


@needs_data
def test_subcategory_outside_project_is_404():
    assert client.get(f"/projects/{PROJECT}/subcategories/999999").status_code == 404


@needs_data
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
                                      reason="no site_stats loaded (scripts/site_history.py + app.loaders.site_stats)")


@needs_site_stats
def test_overview_matches_the_frontend_tiles_and_chart():
    o = client.get(f"/projects/{PROJECT}/overview").json()
    assert o["role"] == "client"
    # same tiles, same order as design/apps/web/src/mocks/overview.ts
    assert [k["label"] for k in o["kpis"]] == [
        "Total traffic", "Authority score", "Ranking pages", "Category pages",
        "Organic keywords", "Paid keywords", "Backlinks", "Referring domains"]
    t = o["traffic"]
    assert len(t["months"]) == len(t["organic"]) == len(t["paid"]) <= 24
    assert t["months"] == sorted(t["months"]) and t["months"][-1] == o["month"]
    total = next(k for k in o["kpis"] if k["key"] == "total_traffic")
    assert total["value"] == t["organic"][-1] + t["paid"][-1]
    if o["traffic_split"]:
        assert abs(o["traffic_split"]["organic"] + o["traffic_split"]["paid"] - 100) < 0.11
    # each tile's chart history lines up with the chart's months, and ends at the tile's value
    for k in o["kpis"]:
        if k["history"] is not None:
            assert len(k["history"]) == len(t["months"]), k["key"]
            assert k["history"][-1] == k["value"], k["key"]
    assert total["history"] == [a + b for a, b in zip(t["organic"], t["paid"])]
    assert {k["key"] for k in o["kpis"] if k["history"] is None} >= {
        "authority_score", "ranking_pages", "backlinks", "referring_domains"}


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
    ids = [r["subcategory"]["id"] for r in rows]
    assert len(ids) == len(set(ids))                                  # one row per topic
    for r in rows:
        assert r["subcategory"]["id"] in in_tree
        assert r["status"] in ("performing", "potential", "not-ranking", "gap")
        assert [c["site_id"] for c in r["cells"]] == site_ids         # every site, client first
        for c in r["cells"]:
            assert (c["page_id"] is None) == (c["pages"] == 0)
        # a content gap has no client page
        if r["status"] == "gap":
            assert r["cells"][0]["page_id"] is None
    # a leaf's rows are just itself
    leaf = next(n for n in tree if n["child_count"] == 0 and n["id"] in ids)
    leaf_rows = client.get(f"/projects/{PROJECT}/subcategories/{leaf['id']}/page-rows").json()
    assert [r["subcategory"]["id"] for r in leaf_rows] == [leaf["id"]]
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
    # the same latest month and organic traffic as the Overview's chart
    assert client_row["stats_month"] == overview["month"]
    assert client_row["organic_traffic"] == overview["traffic"]["organic"][-1]
    assert all(s["ranking_pages"] is None for s in sites)   # not loaded yet

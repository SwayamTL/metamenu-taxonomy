"""
API tests against a REAL, loaded database (DATABASE_URL). They read data and only write plan items,
which they delete again. Run: pytest -q
"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import engine
from app.main import app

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

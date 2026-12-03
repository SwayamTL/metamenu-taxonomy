"""Schema markup card: the raw_scrape loader's rules, the status rules (no database), and the endpoint (loaded database)."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import engine
from app.loaders.raw_scrape import jsonld_types, wins
from app.main import app
from app.routers.schema_markup import MIN_REFERENCE, TYPE_NAMES, judge

client = TestClient(app)


# ---- loader -------------------------------------------------------------------------------------------------------

def test_jsonld_types_full_page_with_and_without_types():
    assert jsonld_types({"status": "ok", "jsonld_types": "WebPage | BreadcrumbList | ListItem | BreadcrumbList"}) \
        == ["WebPage", "BreadcrumbList", "ListItem"]
    assert jsonld_types({"status": "ok", "jsonld_types": ""}) == []
    assert jsonld_types({"status": "ok_lang_es-US", "jsonld_types": ""}) == []


def test_jsonld_types_not_read_is_none():
    """Target's shell (ok_no_jsonld) and failed fetches never rendered JSON-LD: not checked, not "none"."""
    for status in ("ok_no_jsonld", "failed", "no_grid", "no_page_content"):
        assert jsonld_types({"status": status, "jsonld_types": ""}) is None


def test_later_row_wins_unless_it_failed():
    ok, failed = {"status": "ok"}, {"status": "failed"}
    assert wins(ok, None) and wins(ok, failed) and wins(failed, failed)
    assert not wins(failed, ok)


# ---- status rules -------------------------------------------------------------------------------------------------

def _ref(checked, **with_type):
    return {"checked": checked, **{t: with_type.get(t, 0) for t in TYPE_NAMES}}


def test_judge_on_the_page_itself():
    page = {"jsonld_types": ["CollectionPage", "ItemList"]}
    assert judge("ItemList", page, None) == {"status": "present", "basis": "page"}
    assert judge("FAQPage", page, None) == {"status": "missing", "basis": "page"}


def test_judge_no_page():
    assert judge("ItemList", None, _ref(100))["status"] == "no_page"


def test_judge_infers_from_the_site_when_its_pages_agree():
    page = {"jsonld_types": None}
    ref = _ref(28, BreadcrumbList=28)
    assert judge("BreadcrumbList", page, ref) == {"status": "present", "basis": "site",
                                                  "reference_pages": 28, "reference_with_type": 28}
    assert judge("ItemList", page, ref)["status"] == "missing"


def test_judge_unknown_when_the_site_is_split_or_too_few_pages():
    page = {"jsonld_types": None}
    assert judge("BreadcrumbList", page, _ref(100, BreadcrumbList=85))["status"] == "unknown"
    assert judge("ItemList", page, _ref(MIN_REFERENCE - 1))["status"] == "unknown"
    assert judge("ItemList", page, None)["status"] == "unknown"


# ---- endpoint (needs the loaded Baby database) --------------------------------------------------------------------

def _scraped():
    with engine.connect() as conn:
        project = conn.execute(text("SELECT id FROM projects ORDER BY id LIMIT 1")).scalar()
        loaded = conn.execute(text("SELECT EXISTS (SELECT 1 FROM pages WHERE jsonld_types IS NOT NULL)")).scalar()
    return project if loaded else None


PROJECT = _scraped()
needs_scrape = pytest.mark.skipif(PROJECT is None, reason="no raw scrape loaded (python -m app.loaders.raw_scrape)")


@needs_scrape
def test_schema_shape_for_every_node():
    """Four types in order, one page and one status per site (client first), and the client's page is the node's url."""
    tree = client.get(f"/projects/{PROJECT}/subcategories").json()
    for node in tree[:60]:
        d = client.get(f"/projects/{PROJECT}/subcategories/{node['id']}/schema").json()
        assert [t["name"] for t in d["types"]] == TYPE_NAMES
        assert d["pages"][0]["role"] == "client"
        assert d["pages"][0]["url"] == node["url"]
        for t in d["types"]:
            assert [s["site_id"] for s in t["statuses"]] == [p["site_id"] for p in d["pages"]]
            for s, p in zip(t["statuses"], d["pages"]):
                assert (s["status"] == "no_page") == (p["page_id"] is None)
                assert (s["basis"] == "page") == (p["checked"] and p["page_id"] is not None)


@needs_scrape
def test_schema_unknown_node_404():
    assert client.get(f"/projects/{PROJECT}/subcategories/999999999/schema").status_code == 404

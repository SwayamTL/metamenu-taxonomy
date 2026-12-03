"""app.serve: the built frontend and the API from one process (the single-service Render deploy). No database needed."""
import pytest
from fastapi.testclient import TestClient

import app.serve as serve


@pytest.fixture
def client(tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<!doctype html><div id=root></div>")
    (tmp_path / "assets" / "index-abc.js").write_text("console.log(1)")
    (tmp_path / "favicon.svg").write_text("<svg/>")
    (tmp_path.parent / "secret.txt").write_text("no")
    monkeypatch.setattr(serve, "STATIC_DIR", tmp_path)
    return TestClient(serve.site)


def test_built_files_are_served(client):
    r = client.get("/assets/index-abc.js")
    assert r.status_code == 200 and r.text == "console.log(1)"
    assert "immutable" in r.headers["cache-control"]
    assert client.get("/favicon.svg").text == "<svg/>"


def test_app_routes_get_index_html(client):
    for path in ("/", "/categories", "/categories/12?tab=pages"):
        r = client.get(path)
        assert r.status_code == 200 and "id=root" in r.text, path
        assert r.headers["cache-control"] == "no-cache"


def test_missing_asset_is_404_not_html(client):
    assert client.get("/assets/index-old.js").status_code == 404


def test_no_files_outside_the_build(client):
    for path in ("/..%2Fsecret.txt", "/assets/..%2F..%2Fsecret.txt"):
        r = client.get(path)
        assert r.text != "no", path


def test_api_is_under_api(client):
    # The API's own routes, with /api removed; the OpenAPI schema needs no database.
    r = client.get("/api/openapi.json")
    assert r.status_code == 200 and r.json()["info"]["title"] == "Metamenu API"

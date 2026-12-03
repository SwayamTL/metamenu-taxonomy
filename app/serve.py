"""
The whole app from one process: the built frontend at /, the API at /api (prefix removed, as the Vite dev proxy does).
Used by the single-service Render deploy (Dockerfile.render, render.yaml, docs/DEPLOY_RENDER.md). Run it locally:
    cd design && pnpm --filter web build && cd .. && uv run uvicorn app.serve:site   # http://localhost:8000
`app.main:app` stays the API on its own (development, the Netlify setup in docs/DEPLOY.md).
"""
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse

from app.main import app as api

# The frontend build: /app/static in the image, design/apps/web/dist in a checkout.
STATIC_DIR = Path(os.environ.get(
    "STATIC_DIR", Path(__file__).resolve().parent.parent / "design" / "apps" / "web" / "dist",
)).resolve()

site = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
# The tree endpoint is ~250 KB of JSON: compress what goes over the internet.
site.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)
site.mount("/api", api)   # /api/projects -> the API's /projects; /api/docs works too


@site.get("/{path:path}", include_in_schema=False)
def frontend(path: str) -> FileResponse:
    """A built file if there is one, else index.html: the app routes in the browser (/categories/12 …)."""
    index = STATIC_DIR / "index.html"
    if not index.is_file():
        raise HTTPException(503, f"Frontend not built: no {index}")
    file = (STATIC_DIR / path).resolve()
    if path and file.is_file() and file.is_relative_to(STATIC_DIR):
        # Vite puts a content hash in every asset name, so those never change.
        cache = "public, max-age=31536000, immutable" if path.startswith("assets/") else "no-cache"
        return FileResponse(file, headers={"Cache-Control": cache})
    if path.startswith("assets/"):
        raise HTTPException(404)   # a missing script must not come back as HTML
    return FileResponse(index, headers={"Cache-Control": "no-cache", "X-Robots-Tag": "noindex, nofollow"})

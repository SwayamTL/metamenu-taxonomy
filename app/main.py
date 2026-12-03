"""
FastAPI app. Run it:  uvicorn app.main:app --reload   then open http://localhost:8000/docs
"""
import psycopg.errors
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db import engine
from app.routers import (
    competitors, keywords, overview, plan_items, projects, proposals, recommendations, schema_markup, subcategories,
)

app = FastAPI(
    title="Metamenu API",
    version="0.1.0",
    description="Category-page SEO analysis: a client's subcategories vs its competitors'.",
)

# The frontend runs on another origin during development. Tighten this before going live.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

app.include_router(projects.router)
app.include_router(subcategories.router)
app.include_router(keywords.router)
app.include_router(overview.router)
app.include_router(competitors.router)
app.include_router(recommendations.router)
app.include_router(plan_items.router)
app.include_router(proposals.router)
app.include_router(schema_markup.router)


@app.exception_handler(DBAPIError)
async def database_rule_broken(request: Request, exc: DBAPIError):
    """The database is the last line of defence (constraints + triggers). Turn its 'no' into a clean 4xx."""
    orig = exc.orig
    if isinstance(orig, psycopg.errors.UniqueViolation):
        return JSONResponse(status_code=409, content={"detail": "Already exists", "db": orig.diag.message_primary})
    if isinstance(orig, (psycopg.errors.RaiseException, psycopg.errors.CheckViolation,
                         psycopg.errors.ForeignKeyViolation, psycopg.errors.NotNullViolation)):
        # RaiseException = one of our triggers said no, e.g. "subcategory 5 is not in the client's tree"
        return JSONResponse(status_code=422, content={"detail": orig.diag.message_primary})
    raise exc


@app.get("/health", tags=["health"])
def health() -> dict:
    """Is the API up, and can it reach the database?"""
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}

"""Baseline: the schema we built and tested by hand (migrations/sql/001..010).

Revision ID: 0001
Revises:
Create Date: 2026-11-30

Runs the SQL files exactly as they are, in order, so the database Alembic builds is the one
we tested. Every change AFTER this is a normal Alembic revision; never edit these SQL files.

Databases built from the older db/*.sql files use the old names (categories, page_category_map, ...):
drop and rebuild them; don't `alembic stamp` them.
"""
from pathlib import Path

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

SQL_DIR = Path(__file__).resolve().parent.parent / "sql"
FILES = [
    "001_schema.sql",               # sites, pages, page_stats
    "002_subcategories.sql",           # subcategories (taxonomy tree)
    "003_page_subcategories.sql",    # page -> subcategory labels
    "004_match_confidence.sql",     # AI confidence on labels
    "005_projects.sql",             # projects, project_competitors (+ triggers)
    "006_project_pages_view.sql",   # view: project_pages
    "007_plan_items.sql",           # plan_items (+ trigger)
    "008_recommendations.sql",      # runs, recommendations, view current_recommendations
    "009_page_type_labels.sql",     # brand / hub flags
    "010_keywords.sql",             # keywords, keyword_stats, keyword_subcategories, rankings
]


def _without_transaction_lines(sql: str) -> str:
    """Drop the files' own BEGIN; / COMMIT; lines.

    Alembic already runs this whole revision in ONE transaction. Postgres transactions don't
    nest, so a COMMIT inside a file would commit half the baseline and leave the rest unprotected.
    """
    keep = [line for line in sql.splitlines() if line.strip().upper() not in ("BEGIN;", "COMMIT;")]
    return "\n".join(keep)


def upgrade() -> None:
    # Use psycopg directly, with no parameters: then '%' (in trigger messages) and ':' mean nothing special.
    cursor = op.get_bind().connection.dbapi_connection.cursor()
    for name in FILES:
        cursor.execute(_without_transaction_lines((SQL_DIR / name).read_text(encoding="utf-8")))


def downgrade() -> None:
    op.execute("""
        DROP VIEW  IF EXISTS current_recommendations, project_pages;
        DROP TABLE IF EXISTS rankings, keyword_subcategories, keyword_stats, keywords,
                             page_type_labels, plan_items, recommendations, runs,
                             project_competitors, projects, page_subcategories, subcategories,
                             page_stats, pages, sites CASCADE;
        DROP FUNCTION IF EXISTS check_competitor_not_client, check_project_consistency,
                                check_plan_item, check_recommendation CASCADE;
    """)

"""page jsonld: which schema.org types each page's JSON-LD has, from the raw scrape

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-03

For the Subcategory screen's Schema markup card (docs/SCHEMA_MARKUP_PLAN.md):
  * pages.scrape_status: the scraper's status for the page.
  * pages.jsonld_types: the @types found; NULL = not checked (the page didn't render fully), '{}' = none found.
Filled by python -m app.loaders.raw_scrape. No hand-written parts.
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('pages', sa.Column('scrape_status', sa.Text(), nullable=True))
    op.add_column('pages', sa.Column('jsonld_types', postgresql.ARRAY(sa.Text()), nullable=True))


def downgrade() -> None:
    op.drop_column('pages', 'jsonld_types')
    op.drop_column('pages', 'scrape_status')

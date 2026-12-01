"""subcategory source: client_site (scraped from the client's site) or ai / human (proposed by us)

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-01 14:36:32.512313

Every existing node came from Target's own site (its product-type list and its menu), so the default
'client_site' is right for all of them.
"""
from alembic import op
import sqlalchemy as sa


revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('subcategories', sa.Column('source', sa.Text(), server_default='client_site', nullable=False))
    # autogenerate can't see CHECK constraints
    op.create_check_constraint('subcategories_source_check', 'subcategories',
                               "source IN ('client_site', 'ai', 'human')")


def downgrade() -> None:
    op.drop_constraint('subcategories_source_check', 'subcategories', type_='check')
    op.drop_column('subcategories', 'source')

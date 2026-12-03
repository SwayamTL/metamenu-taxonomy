"""site_stats: the team's site sheet (Ahrefs) next to DataForSEO

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-03

The Overview's new source (data/sites/overview/*.csv, loaded by python -m app.loaders.site_sheet) has total traffic
but no organic/paid split, and adds Domain Rating, backlinks, referring domains, ranking pages and category pages.
  * total_traffic: NOT NULL; existing DataForSEO rows get organic + paid.
  * organic_traffic, paid_traffic and the position buckets become nullable, without defaults: NULL = the source
    doesn't give it (a 0 would be a fake number).
  * new nullable columns for the sheet's metrics, with CHECKs (hand-written: autogenerate can't see them).
"""
from alembic import op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None

NULLABLE = ['organic_traffic', 'paid_traffic', 'organic_pos_1', 'organic_pos_2_3', 'organic_pos_4_10',
            'organic_pos_11_100']
OLD_CHECK = "organic_keywords >= 0 AND organic_traffic >= 0 AND paid_keywords >= 0 AND paid_traffic >= 0"
NEW_CHECK = (OLD_CHECK + " AND total_traffic >= 0 AND backlinks >= 0 AND referring_domains >= 0"
             " AND ranking_pages >= 0 AND category_pages >= 0")


def upgrade() -> None:
    op.add_column('site_stats', sa.Column('total_traffic', sa.BigInteger(), nullable=True))
    op.execute("UPDATE site_stats SET total_traffic = organic_traffic + paid_traffic")
    op.alter_column('site_stats', 'total_traffic', nullable=False)
    for col in NULLABLE:
        op.alter_column('site_stats', col, nullable=True, server_default=None)
    op.add_column('site_stats', sa.Column('domain_rating', sa.SmallInteger(), nullable=True))
    op.add_column('site_stats', sa.Column('backlinks', sa.BigInteger(), nullable=True))
    op.add_column('site_stats', sa.Column('referring_domains', sa.Integer(), nullable=True))
    op.add_column('site_stats', sa.Column('ranking_pages', sa.Integer(), nullable=True))
    op.add_column('site_stats', sa.Column('category_pages', sa.Integer(), nullable=True))
    op.drop_constraint('site_stats_non_negative_check', 'site_stats', type_='check')
    op.create_check_constraint('site_stats_non_negative_check', 'site_stats', NEW_CHECK)
    op.create_check_constraint('site_stats_domain_rating_check', 'site_stats', "domain_rating BETWEEN 0 AND 100")


def downgrade() -> None:
    # Sheet rows have no organic/paid split, so they can't go back into the old shape.
    op.execute("DELETE FROM site_stats WHERE organic_traffic IS NULL OR paid_traffic IS NULL")
    op.drop_constraint('site_stats_domain_rating_check', 'site_stats', type_='check')
    op.drop_constraint('site_stats_non_negative_check', 'site_stats', type_='check')
    op.create_check_constraint('site_stats_non_negative_check', 'site_stats', OLD_CHECK)
    for col in ['category_pages', 'ranking_pages', 'referring_domains', 'backlinks', 'domain_rating']:
        op.drop_column('site_stats', col)
    for col in NULLABLE:
        op.execute(f"UPDATE site_stats SET {col} = 0 WHERE {col} IS NULL")
        op.alter_column('site_stats', col, nullable=False, server_default=sa.text('0'))
    op.drop_column('site_stats', 'total_traffic')

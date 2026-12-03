"""proposals: dismissable proposed nodes, enforced against the action plan

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-03

A proposed subcategory is a node with source ai / human (docs/BABY_PLAN.md §8). People accept one by adding it to
the action plan (derived, never stored) or dismiss it:
  * subcategories.dismissed_at: NULL = open. Only proposals can be dismissed (CHECK).
  * trigger check_subcategory_dismissal: a node in the action plan can't be dismissed (remove it from the plan first).
  * check_plan_item (replaced): a plan item can't point at a dismissed node.
Hand-written parts: the CHECK, both functions and the trigger.
"""
from alembic import op
import sqlalchemy as sa

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None

PLAN_ITEM_CHECK = """
CREATE OR REPLACE FUNCTION check_plan_item() RETURNS trigger AS $$
DECLARE client BIGINT;
BEGIN
  SELECT client_site_id INTO client FROM projects WHERE id = NEW.project_id;

  IF NOT EXISTS (SELECT 1 FROM subcategories WHERE id = NEW.subcategory_id AND site_id = client) THEN
    RAISE EXCEPTION 'subcategory % is not in the client''s subcategory tree for project %',
                    NEW.subcategory_id, NEW.project_id;
  END IF;
  {dismissed_check}
  IF NEW.page_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pages WHERE id = NEW.page_id AND site_id = client) THEN
    RAISE EXCEPTION 'page % is not a page of the client of project %', NEW.page_id, NEW.project_id;
  END IF;

  NEW.updated_at := now();   -- keep updated_at honest on every change, whoever makes it
  RETURN NEW;
END $$ LANGUAGE plpgsql;
"""
DISMISSED_CHECK = """IF EXISTS (SELECT 1 FROM subcategories WHERE id = NEW.subcategory_id AND dismissed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'subcategory % is a dismissed proposal; restore it first', NEW.subcategory_id;
  END IF;"""


def upgrade() -> None:
    op.add_column('subcategories', sa.Column('dismissed_at', sa.DateTime(timezone=True), nullable=True))
    op.create_check_constraint('subcategories_only_proposals_dismissed', 'subcategories',
                               "dismissed_at IS NULL OR source <> 'client_site'")
    op.execute("""
        CREATE OR REPLACE FUNCTION check_subcategory_dismissal() RETURNS trigger AS $$
        BEGIN
          IF NEW.dismissed_at IS NOT NULL AND OLD.dismissed_at IS NULL
             AND EXISTS (SELECT 1 FROM plan_items WHERE subcategory_id = NEW.id) THEN
            RAISE EXCEPTION 'subcategory % is in the action plan: remove it from the plan before dismissing it', NEW.id;
          END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER trg_subcategory_dismissal
          BEFORE UPDATE OF dismissed_at ON subcategories
          FOR EACH ROW EXECUTE FUNCTION check_subcategory_dismissal();
    """)
    op.execute(PLAN_ITEM_CHECK.replace("{dismissed_check}", DISMISSED_CHECK))


def downgrade() -> None:
    op.execute(PLAN_ITEM_CHECK.replace("{dismissed_check}", ""))
    op.execute("DROP TRIGGER trg_subcategory_dismissal ON subcategories; DROP FUNCTION check_subcategory_dismissal();")
    op.drop_constraint('subcategories_only_proposals_dismissed', 'subcategories', type_='check')
    op.drop_column('subcategories', 'dismissed_at')

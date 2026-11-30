-- =====================================================================
-- Migration 008: runs + recommendations
--   run            = one execution of the generator for a project (a snapshot)
--   recommendation = a suggestion from that run (or from a human), BEFORE anyone decides
--   plan_item      = the user's decision (migration 007), now linked back to its recommendation
--
-- Deliberately NOT here (decided in design):
--   - no 'dismissed' / 'accepted' status: the UI only has Add / In plan / remove.
--     "In plan" is derived: a plan_item with the same identity exists.
--   - no parent_id: a human suggestion is linked to the AI one by sharing the same
--     identity (project, rec_type, subcategory, page, proposed_name).
--   - no action_type column: it follows from rec_type (see current_recommendations).
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS runs (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id   BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  generator    TEXT NOT NULL,                 -- 'rules-v1', later e.g. 'jev-recs-v2'
  started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at  TIMESTAMPTZ,                   -- NULL = still running or crashed -> never shown
  notes        TEXT
);


CREATE TABLE IF NOT EXISTS recommendations (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id     BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  run_id         BIGINT REFERENCES runs(id) ON DELETE CASCADE,
                 -- NULL only for human suggestions (they don't come from a run)

  -- what kind, and what it's about (real columns: we filter and join on these)
  rec_type       TEXT NOT NULL CHECK (rec_type IN
                   ('content_gap', 'structure', 'page_fix', 'proposed_subcategory')),
  subcategory_id    BIGINT NOT NULL REFERENCES subcategories(id),
  page_id        BIGINT REFERENCES pages(id) ON DELETE SET NULL,   -- the client page, if any
  proposed_name  TEXT,                                             -- only for proposed_subcategory

  -- what the user reads
  title          TEXT NOT NULL,       -- 'Create a category page for Upright Freezers'
  evidence       TEXT,                -- 'Best Buy ranks with 2 pages, 3,162 visits a month'
  score          INTEGER,             -- traffic at stake, FROZEN at run time; used to sort

  source         TEXT NOT NULL CHECK (source IN ('rule', 'ai', 'human')),
  status         TEXT NOT NULL DEFAULT 'suggested'
                 CHECK (status IN ('suggested', 'pending_review', 'approved', 'rejected')),
                 -- 'suggested' for rule/ai rows; the review states are for human suggestions

  details        JSONB NOT NULL DEFAULT '{}',
                 -- type-specific, display-only extras, e.g.
                 -- structure:   {"client_breadcrumb": [...], "competitor_breadcrumb": [...]}
                 -- content_gap: {"competitors": {"Best Buy": {"pages": 2, "traffic": 3162}}}
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Row rules
  CONSTRAINT human_rows_have_no_run  CHECK ((source = 'human') = (run_id IS NULL)),
  CONSTRAINT review_states_are_human CHECK ((source = 'human') = (status <> 'suggested')),
  CONSTRAINT proposed_name_only_for_proposals
                                     CHECK (proposed_name IS NULL OR rec_type = 'proposed_subcategory'),

  -- Identity: one suggestion per thing per run (and one human suggestion per thing).
  CONSTRAINT recommendations_identity
    UNIQUE NULLS NOT DISTINCT (run_id, rec_type, subcategory_id, page_id, proposed_name)
);

CREATE INDEX IF NOT EXISTS idx_recs_project_subcategory ON recommendations(project_id, subcategory_id);
  -- serves the Subcategory screen: "suggestions for this subcategory in this project"


-- Same cross-table rule as plan_items: subcategory in the client's tree, page is the client's.
CREATE OR REPLACE FUNCTION check_recommendation() RETURNS trigger AS $$
DECLARE client BIGINT;
BEGIN
  SELECT client_site_id INTO client FROM projects WHERE id = NEW.project_id;
  IF NOT EXISTS (SELECT 1 FROM subcategories WHERE id = NEW.subcategory_id AND site_id = client) THEN
    RAISE EXCEPTION 'subcategory % is not in the client''s tree for project %', NEW.subcategory_id, NEW.project_id;
  END IF;
  IF NEW.page_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pages WHERE id = NEW.page_id AND site_id = client) THEN
    RAISE EXCEPTION 'page % is not a page of the client of project %', NEW.page_id, NEW.project_id;
  END IF;
  IF NEW.run_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM runs WHERE id = NEW.run_id AND project_id = NEW.project_id) THEN
    RAISE EXCEPTION 'run % belongs to a different project', NEW.run_id;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_recommendation ON recommendations;
CREATE TRIGGER trg_recommendation
  BEFORE INSERT OR UPDATE ON recommendations
  FOR EACH ROW EXECUTE FUNCTION check_recommendation();


-- Where did this plan item come from? NULL = typed by hand.
-- SET NULL: deleting an old run must never delete the user's plan.
ALTER TABLE plan_items
  ADD COLUMN IF NOT EXISTS recommendation_id BIGINT REFERENCES recommendations(id) ON DELETE SET NULL;


-- ---------------------------------------------------------------------
-- What the screens read: the latest finished run per project, plus human suggestions,
-- with action_type derived and the "In plan" flag computed (never stored).
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW current_recommendations AS
SELECT r.*,
       CASE r.rec_type
         WHEN 'content_gap'          THEN 'new_page'
         WHEN 'proposed_subcategory' THEN 'new_page'
         WHEN 'structure'            THEN 'structure'
         WHEN 'page_fix'             THEN 'page_fix'
       END AS action_type,
       EXISTS (
         SELECT 1 FROM plan_items pi
         WHERE pi.project_id = r.project_id
           AND pi.subcategory_id = r.subcategory_id
           AND pi.proposed_name IS NOT DISTINCT FROM r.proposed_name
           AND pi.action_type = CASE r.rec_type
                                  WHEN 'content_gap' THEN 'new_page' WHEN 'proposed_subcategory' THEN 'new_page'
                                  WHEN 'structure' THEN 'structure' ELSE 'page_fix' END
       ) AS in_plan
FROM recommendations r
WHERE
  -- human suggestions that are still relevant
  (r.source = 'human' AND r.status IN ('pending_review', 'approved'))
  OR
  -- machine suggestions from the newest FINISHED run of the project...
  (r.run_id = (SELECT id FROM runs
               WHERE project_id = r.project_id AND finished_at IS NOT NULL
               ORDER BY finished_at DESC LIMIT 1)
   -- ...unless a human suggestion for the same thing was approved (it replaces the machine one)
   AND NOT EXISTS (SELECT 1 FROM recommendations h
                   WHERE h.source = 'human' AND h.status = 'approved'
                     AND h.project_id = r.project_id AND h.rec_type = r.rec_type
                     AND h.subcategory_id = r.subcategory_id
                     AND h.page_id IS NOT DISTINCT FROM r.page_id
                     AND h.proposed_name IS NOT DISTINCT FROM r.proposed_name));

COMMIT;

-- =====================================================================
-- Migration 005: projects
--   1. subcategories get an owner (site_id): each client has its own tree, all in ONE table
--   2. projects:            one pitch = client + branch of their tree
--   3. project_competitors: which sites compete in that pitch
--   (the first project itself is created by seed_projects.sql, after the data is loaded)
-- Everything runs in one transaction: if any step fails, nothing changes.
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- 1. subcategories.site_id — whose taxonomy this node belongs to
-- Adding a NOT NULL column to a table that has rows takes 3 steps:
--   add it nullable -> fill existing rows -> then set NOT NULL.
-- ---------------------------------------------------------------------
ALTER TABLE subcategories ADD COLUMN IF NOT EXISTS site_id BIGINT REFERENCES sites(id);

UPDATE subcategories
SET    site_id = (SELECT id FROM sites WHERE domain_name = 'target.com')
WHERE  site_id IS NULL;            -- everything loaded so far is Target's tree

ALTER TABLE subcategories ALTER COLUMN site_id SET NOT NULL;

-- Unique among siblings *within one client's tree*. The old rule (parent_id, name)
-- would stop a second client from having its own "Kitchen Appliances" root.
ALTER TABLE subcategories DROP CONSTRAINT IF EXISTS subcategories_parent_id_name_key;
ALTER TABLE subcategories DROP CONSTRAINT IF EXISTS subcategories_site_parent_name_key;  -- no ADD CONSTRAINT IF NOT EXISTS
ALTER TABLE subcategories ADD CONSTRAINT subcategories_site_parent_name_key
  UNIQUE NULLS NOT DISTINCT (site_id, parent_id, name);


-- ---------------------------------------------------------------------
-- 2. projects — one pitch / engagement
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name              TEXT NOT NULL UNIQUE,                         -- 'Target – Kitchen Appliances'
  client_site_id    BIGINT NOT NULL REFERENCES sites(id),         -- who we're pitching
  root_subcategory_id  BIGINT NOT NULL REFERENCES subcategories(id),    -- which branch of their tree
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ---------------------------------------------------------------------
-- 3. project_competitors — pure pair table, so the pair IS the primary key
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS project_competitors (
  project_id          BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                      -- delete a project -> its competitor list goes too
  competitor_site_id  BIGINT NOT NULL REFERENCES sites(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, competitor_site_id)
                      -- composite PK: no duplicate competitor per project,
                      -- and its index serves "competitors of project X"
);


-- ---------------------------------------------------------------------
-- Rules a CHECK can't express (they need to look at ANOTHER table),
-- so they're triggers: Postgres runs the function before each insert/update
-- and RAISE rejects the row, whichever script or person sent it.
-- ---------------------------------------------------------------------

-- 3a. A competitor can't be the project's own client.
CREATE OR REPLACE FUNCTION check_competitor_not_client() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM projects
             WHERE id = NEW.project_id AND client_site_id = NEW.competitor_site_id) THEN
    RAISE EXCEPTION 'site % is the client of project %, it cannot also be a competitor',
                    NEW.competitor_site_id, NEW.project_id;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_competitor_not_client ON project_competitors;
CREATE TRIGGER trg_competitor_not_client
  BEFORE INSERT OR UPDATE ON project_competitors
  FOR EACH ROW EXECUTE FUNCTION check_competitor_not_client();

-- 3b. A project's root subcategory must come from the client's own tree,
--     and (if the client changes) the new client can't already be a competitor.
CREATE OR REPLACE FUNCTION check_project_consistency() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM subcategories
                 WHERE id = NEW.root_subcategory_id AND site_id = NEW.client_site_id) THEN
    RAISE EXCEPTION 'subcategory % is not in the subcategory tree of site %',
                    NEW.root_subcategory_id, NEW.client_site_id;
  END IF;
  IF EXISTS (SELECT 1 FROM project_competitors
             WHERE project_id = NEW.id AND competitor_site_id = NEW.client_site_id) THEN
    RAISE EXCEPTION 'site % is already a competitor in project %', NEW.client_site_id, NEW.id;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_project_consistency ON projects;
CREATE TRIGGER trg_project_consistency
  BEFORE INSERT OR UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION check_project_consistency();


COMMIT;

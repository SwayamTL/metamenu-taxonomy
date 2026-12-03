-- =====================================================================
-- Seed data (not a migration): the first project.
-- Run AFTER the loaders, because it needs target.com, bestbuy.com and Target's
-- "Kitchen Appliances" root to exist.  psql "$DATABASE_URL" -f seed_projects.sql
-- Migrations change the SHAPE of the database; seeds put DATA in it. Keep them apart:
-- a seed inside a migration silently inserts nothing if the data isn't there yet.
-- Safe to re-run (ON CONFLICT DO NOTHING).
-- =====================================================================
BEGIN;

-- Seed the first project. Looks things up by name, never by hard-coded id.
-- ---------------------------------------------------------------------
INSERT INTO projects (name, client_site_id, root_subcategory_id)
SELECT 'Target – Kitchen Appliances', s.id, c.id
FROM   sites s
JOIN   subcategories c ON c.site_id = s.id AND c.parent_id IS NULL AND c.name = 'Kitchen Appliances'
WHERE  s.domain_name = 'target.com'
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_competitors (project_id, competitor_site_id)
SELECT p.id, s.id
FROM   projects p, sites s
WHERE  p.name = 'Target – Kitchen Appliances'
  AND  s.domain_name IN ('bestbuy.com', 'walmart.com')   -- a site not loaded yet is simply skipped
ON CONFLICT DO NOTHING;


-- Fail loudly if the seed found nothing to insert.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM projects WHERE name = 'Target – Kitchen Appliances') THEN
    RAISE EXCEPTION 'project not created: load sites, pages and subcategories first';
  END IF;
END $$;

COMMIT;

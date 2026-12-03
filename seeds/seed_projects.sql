-- =====================================================================
-- Seed data (not a migration): the Baby project.
-- Run AFTER the loaders, because it needs target.com, walmart.com and the
-- "Baby Products" taxonomy root on target.com to exist.
--   python -m app.jobs.seed        (or: psql "$DATABASE_URL" -f seeds/seed_projects.sql)
-- Migrations change the SHAPE of the database; seeds put DATA in it. Keep them apart:
-- a seed inside a migration silently inserts nothing if the data isn't there yet.
-- Safe to re-run (ON CONFLICT DO NOTHING).
-- The Kitchen Appliances project (Target vs Best Buy + Walmart) is in seeds/legacy/.
-- =====================================================================
BEGIN;

-- Looks things up by name, never by hard-coded id.
INSERT INTO projects (name, client_site_id, root_subcategory_id)
SELECT 'Target – Baby Products', s.id, c.id
FROM   sites s
JOIN   subcategories c ON c.site_id = s.id AND c.parent_id IS NULL AND c.name = 'Baby Products'
WHERE  s.domain_name = 'target.com'
ON CONFLICT (name) DO NOTHING;

-- Walmart is the only competitor.
INSERT INTO project_competitors (project_id, competitor_site_id)
SELECT p.id, s.id
FROM   projects p, sites s
WHERE  p.name = 'Target – Baby Products'
  AND  s.domain_name = 'walmart.com'
ON CONFLICT DO NOTHING;

-- Fail loudly if the seed found nothing to insert.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM projects WHERE name = 'Target – Baby Products') THEN
    RAISE EXCEPTION 'project not created: load sites, pages and the Baby Products taxonomy first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM project_competitors pc JOIN projects p ON p.id = pc.project_id
                 WHERE p.name = 'Target – Baby Products') THEN
    RAISE EXCEPTION 'competitor not added: load walmart.com pages first';
  END IF;
END $$;

COMMIT;

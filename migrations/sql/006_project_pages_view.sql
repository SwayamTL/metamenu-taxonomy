-- =====================================================================
-- Migration 006: project_pages view
-- One row = one subcategory label on one page, inside one project, with that page's
-- latest traffic. Screens query this like a table instead of repeating 7 joins.
-- A view stores NO data: it's a saved query, re-run every time you select from it,
-- so it's never stale. (If it ever gets slow: MATERIALIZED VIEW, refreshed on load.)
-- =====================================================================

CREATE OR REPLACE VIEW project_pages AS
WITH RECURSIVE project_subcategories AS (
  -- Every subcategory under each project's root, at ANY depth.
  -- Today the tree is 2 levels, but proposed subcategories will add more; a recursive
  -- CTE keeps working without changes: start at the root, then repeatedly add children.
  SELECT p.id AS project_id, c.id AS subcategory_id
  FROM projects p JOIN subcategories c ON c.id = p.root_subcategory_id
  UNION ALL
  SELECT pc.project_id, c.id
  FROM project_subcategories pc JOIN subcategories c ON c.parent_id = pc.subcategory_id
),
project_sites AS (
  -- The client and its competitors, each tagged with their role.
  SELECT id AS project_id, client_site_id AS site_id, 'client' AS role FROM projects
  UNION ALL
  SELECT project_id, competitor_site_id, 'competitor' FROM project_competitors
)
SELECT
  pc.project_id,
  ps.role,                                   -- 'client' / 'competitor'
  s.id    AS site_id,
  s.name  AS site_name,
  c.id    AS subcategory_id,
  c.name  AS subcategory_name,
  p.id    AS page_id,
  p.url,
  p.breadcrumb,
  p.depth,
  m.source,                                  -- 'golden' / 'ai' / 'human'
  m.grade,
  m.confidence,
  m.is_primary,
  st.as_of,
  st.est_monthly_traffic,
  st.ranking_keywords_count
FROM project_subcategories pc
JOIN subcategories        c  ON c.id = pc.subcategory_id
JOIN page_subcategories m  ON m.subcategory_id = c.id
JOIN pages             p  ON p.id = m.page_id
JOIN project_sites     ps ON ps.project_id = pc.project_id AND ps.site_id = p.site_id
                          -- keeps only pages from THIS project's client + competitors
JOIN sites             s  ON s.id = p.site_id
LEFT JOIN LATERAL (
  -- "Latest snapshot" pattern: for each page, take its newest page_stats row.
  -- LEFT JOIN so a page with no stats yet still appears (traffic = NULL).
  SELECT as_of, est_monthly_traffic, ranking_keywords_count
  FROM page_stats WHERE page_id = p.id
  ORDER BY as_of DESC LIMIT 1
) st ON true;

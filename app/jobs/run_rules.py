"""
Generator 'rules-v2': one run of rule-based recommendations for a project.
(Python port of db/run_rules_v2.sql, same SQL, no psql needed.)

Usage:
    python -m app.jobs.run_rules 1          # project id

Each run ADDS a snapshot; older runs stay, and current_recommendations shows only the newest
FINISHED run. The run is one transaction: if anything fails, no half-run is left behind.

Rules
  content_gap : a competitor has a page labelled with the subcategory itself, and the client has no page for it
                or anything under it (so a group whose client pages sit lower down never fires). Same nodes as
                the API's "gap" status when there are no keywords.
  structure   : the client's page is deeper in its breadcrumb than the strongest competitor CATEGORY page
                (not brand, hub or promo). Each side's page is its unfiltered one first, then by traffic.
                Switches itself on once AI page-type labels exist.
  proposed_subcategory : first adds a node for each product type the taxonomy lacks (the mapper's proposed_term)
                where a competitor's pages earn at least MIN_TRAFFIC visits a month and the client has none, under
                the node most of those pages are labelled with, and files those pages under it (app/proposals.py).
                Then one recommendation per open proposal the client has no page for. Content gaps skip proposals.
                Dismissed proposals are never added again.
"""
import sys

import psycopg

from app.config import settings
from app.proposals import MIN_TRAFFIC, PROPOSE_NODES_SQL, place_pages

CONTENT_GAP = """
WITH per_site AS (
  SELECT subcategory_id, subcategory_name, role, site_name,
         count(*) AS pages, coalesce(sum(est_monthly_traffic), 0) AS traffic
  FROM project_pages
  WHERE project_id = %(project)s AND source = 'ai' AND is_primary
  GROUP BY 1, 2, 3, 4
),
-- The client "has" a node when it has a page labelled with it or with anything under it.
client_has AS (
  WITH RECURSIVE up AS (
    SELECT subcategory_id AS id FROM per_site WHERE role = 'client'
    UNION
    SELECT c.parent_id FROM up JOIN subcategories c ON c.id = up.id WHERE c.parent_id IS NOT NULL
  )
  SELECT id AS subcategory_id FROM up
),
top_competitor AS (
  SELECT DISTINCT ON (subcategory_id) *
  FROM per_site WHERE role = 'competitor'
  ORDER BY subcategory_id, traffic DESC, pages DESC
),
all_competitors AS (
  SELECT subcategory_id,
         jsonb_object_agg(site_name, jsonb_build_object('pages', pages, 'traffic', traffic)) AS competitors
  FROM per_site WHERE role = 'competitor' GROUP BY subcategory_id
)
INSERT INTO recommendations (project_id, run_id, rec_type, subcategory_id, title, evidence, score, source, details)
SELECT %(project)s, %(run_id)s, 'content_gap', t.subcategory_id,
       'Create a category page for ' || t.subcategory_name,
       t.site_name || ' ranks with ' || t.pages || ' page' || CASE WHEN t.pages > 1 THEN 's' ELSE '' END
         || ', ' || to_char(t.traffic, 'FM999,999,999') || ' visits a month',
       t.traffic, 'rule', jsonb_build_object('competitors', a.competitors)
FROM top_competitor t
JOIN all_competitors a USING (subcategory_id)
JOIN subcategories n ON n.id = t.subcategory_id AND n.source = 'client_site'   -- proposals: PROPOSAL_RECS
WHERE t.subcategory_id NOT IN (SELECT subcategory_id FROM client_has)
"""

# Depth is comparable when every site's breadcrumbs start at the same place: the department in the Baby data
# ("Baby > ..."), the site name in the Kitchen crawl of Target and Best Buy (not Walmart's).
STRUCTURE = """
WITH client_page AS (
  SELECT DISTINCT ON (subcategory_id) subcategory_id, subcategory_name, pp.page_id, site_name, breadcrumb, depth,
         coalesce(est_monthly_traffic, 0) AS traffic
  FROM project_pages pp
  JOIN page_type_labels t ON t.page_id = pp.page_id AND t.source = 'ai'
                          AND NOT t.is_brand AND NOT t.is_hub AND NOT t.is_promo
  WHERE project_id = %(project)s AND pp.source = 'ai' AND is_primary AND role = 'client' AND depth > 0
  ORDER BY subcategory_id, pp.is_filtered IS TRUE, est_monthly_traffic DESC NULLS LAST
),
competitor_page AS (
  SELECT DISTINCT ON (subcategory_id) subcategory_id, site_name, breadcrumb, depth,
         coalesce(est_monthly_traffic, 0) AS traffic
  FROM project_pages pp
  JOIN page_type_labels t ON t.page_id = pp.page_id AND t.source = 'ai'
                          AND NOT t.is_brand AND NOT t.is_hub AND NOT t.is_promo
  WHERE project_id = %(project)s AND pp.source = 'ai' AND is_primary AND role = 'competitor' AND depth > 0
  ORDER BY subcategory_id, pp.is_filtered IS TRUE, est_monthly_traffic DESC NULLS LAST
)
INSERT INTO recommendations (project_id, run_id, rec_type, subcategory_id, page_id, title, evidence, score, source, details)
SELECT %(project)s, %(run_id)s, 'structure', c.subcategory_id, c.page_id,
       'Move ' || c.subcategory_name || ' up ' || (c.depth - k.depth) || ' level'
         || CASE WHEN c.depth - k.depth > 1 THEN 's' ELSE '' END,
       c.site_name || ': ' || c.depth || ' levels deep. ' || k.site_name || ': ' || k.depth
         || ' (' || to_char(k.traffic, 'FM999,999,999') || ' visits a month)',
       k.traffic - c.traffic, 'rule',
       jsonb_build_object('client_breadcrumb', c.breadcrumb, 'competitor_site', k.site_name,
                          'competitor_breadcrumb', k.breadcrumb, 'levels_deeper', c.depth - k.depth)
FROM client_page c
JOIN competitor_page k USING (subcategory_id)
WHERE c.depth > k.depth
"""

# One recommendation per OPEN proposal (app/proposals.py) the client has no page for: the competitors' pages
# labelled with the proposal itself. Accepting it = adding this recommendation to the plan (a new_page item on the node).
PROPOSAL_RECS = """
WITH per_site AS (
  SELECT pp.subcategory_id, pp.subcategory_name, pp.role, pp.site_name,
         count(*) AS pages, coalesce(sum(pp.est_monthly_traffic), 0) AS traffic
  FROM project_pages pp
  JOIN subcategories n ON n.id = pp.subcategory_id AND n.source <> 'client_site' AND n.dismissed_at IS NULL
  WHERE pp.project_id = %(project)s AND pp.source = 'ai' AND pp.is_primary
  GROUP BY 1, 2, 3, 4
),
top_competitor AS (
  SELECT DISTINCT ON (subcategory_id) * FROM per_site WHERE role = 'competitor'
  ORDER BY subcategory_id, traffic DESC, pages DESC
),
sites_json AS (
  SELECT subcategory_id,
         jsonb_object_agg(site_name, jsonb_build_object('pages', pages, 'traffic', traffic)) AS sites
  FROM per_site GROUP BY subcategory_id
)
INSERT INTO recommendations (project_id, run_id, rec_type, subcategory_id, title, evidence, score, source, details)
SELECT %(project)s, %(run_id)s, 'proposed_subcategory', t.subcategory_id,
       'Create a category page for ' || t.subcategory_name,
       t.site_name || ' ranks with ' || t.pages || ' page' || CASE WHEN t.pages > 1 THEN 's' ELSE '' END
         || ', ' || to_char(t.traffic, 'FM999,999,999') || ' visits a month. Not a type in the taxonomy yet',
       t.traffic, 'rule', jsonb_build_object('competitors', j.sites, 'proposal', true)
FROM top_competitor t
JOIN sites_json j USING (subcategory_id)
WHERE NOT EXISTS (SELECT 1 FROM per_site c WHERE c.subcategory_id = t.subcategory_id AND c.role = 'client')
"""


def run(project_id: int) -> None:
    with psycopg.connect(settings.database_url) as conn, conn.cursor() as cur:   # one transaction
        if cur.execute("SELECT 1 FROM projects WHERE id = %s", (project_id,)).fetchone() is None:
            sys.exit(f"project {project_id} not found")
        run_id = cur.execute("INSERT INTO runs (project_id, generator) VALUES (%s, 'rules-v2') RETURNING id",
                             (project_id,)).fetchone()[0]
        params = {"project": project_id, "run_id": run_id}
        new_nodes = cur.execute(PROPOSE_NODES_SQL, {**params, "min_traffic": MIN_TRAFFIC}).rowcount
        place_pages(cur)
        gaps = cur.execute(CONTENT_GAP, params).rowcount
        moves = cur.execute(STRUCTURE, params).rowcount
        proposals = cur.execute(PROPOSAL_RECS, params).rowcount
        # Close the run last: until finished_at is set, current_recommendations ignores it.
        cur.execute("UPDATE runs SET finished_at = now() WHERE id = %s", (run_id,))
    print(f"run {run_id}: {gaps} content gaps, {moves} structure moves, {proposals} proposed subcategories "
          f"({new_nodes} new)")


if __name__ == "__main__":
    if len(sys.argv) != 2 or not sys.argv[1].isdigit():
        sys.exit(__doc__)
    run(int(sys.argv[1]))

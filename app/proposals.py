"""
Proposed subcategories: nodes we add to the client's tree for product types the taxonomy lacks.

Where they come from: the mapper flags a page whose products fit no taxonomy type (`page_mappings.proposed_term`,
e.g. "Diaper Fasteners") and labels it with the nearest node it does fit (its "home", e.g. Wipes & Diapering
Supplies). When a competitor's pages for a term earn at least MIN_TRAFFIC visits a month and the client has none,
the rules job adds the term as a node under its home: `subcategories.source = 'ai'`, `code` and
`product_type_id` NULL. The screens show it as an added node (dashed ring), a content gap.

Life of a proposal (state is derived, see STATE_SQL):
  proposed   open node, not in the action plan
  accepted   open node with a plan item: "Add to plan" on its recommendation (rec_type proposed_subcategory)
  dismissed  subcategories.dismissed_at set: gone from the project tree everywhere; restore clears it

Its pages: a page whose proposed_term names an OPEN proposal under the node it is labelled with moves to the
proposal (place_pages). That keeps every rollup the same (the page stays under the same parent) and gives the
proposal the competitor's pages, traffic and status. Dismissing moves them back (unplace_pages). The rules job,
the mappings loader and the API all use these two statements, so a reload or a re-run lands in the same state.

The database enforces the rest (migration 0006): only proposals can be dismissed, a node in the action plan can't
be dismissed, and a dismissed node can't get a plan item.
"""
from sqlalchemy import text

# Below this many visits a month a competitor's pages for a term are noise (the API's MIN_TRAFFIC).
MIN_TRAFFIC = 10

# New proposal nodes for one project. Params: project, min_traffic. Existing names (open, accepted or dismissed,
# anywhere in the client's taxonomy) are never added again, so a dismissal survives every re-run.
PROPOSE_NODES_SQL = """
WITH RECURSIVE tree AS (
  SELECT c.id FROM subcategories c JOIN projects p ON p.root_subcategory_id = c.id WHERE p.id = %(project)s
  UNION ALL
  SELECT c.id FROM subcategories c JOIN tree t ON c.parent_id = t.id WHERE c.dismissed_at IS NULL
),
project_sites AS (
  SELECT client_site_id AS site_id, 'client' AS role FROM projects WHERE id = %(project)s
  UNION ALL
  SELECT competitor_site_id, 'competitor' FROM project_competitors WHERE project_id = %(project)s
),
term_pages AS (   -- home = the labelled node, or its parent when the page already sits on a proposal
  SELECT pm.proposed_term AS term, ps.role, p.site_id,
         CASE WHEN n.source <> 'client_site' THEN n.parent_id ELSE n.id END AS home,
         coalesce(st.est_monthly_traffic, 0) AS traffic
  FROM page_mappings pm
  JOIN pages p ON p.id = pm.page_id
  JOIN project_sites ps ON ps.site_id = p.site_id
  JOIN page_subcategories m ON m.page_id = p.id AND m.source = 'ai' AND m.is_primary
  JOIN tree ON tree.id = m.subcategory_id
  JOIN subcategories n ON n.id = m.subcategory_id
  LEFT JOIN LATERAL (SELECT est_monthly_traffic FROM page_stats WHERE page_id = p.id
                     ORDER BY as_of DESC LIMIT 1) st ON true
  WHERE pm.proposed_term IS NOT NULL
),
best_competitor AS (
  SELECT term, max(traffic) AS traffic FROM (
    SELECT term, site_id, sum(traffic) AS traffic FROM term_pages WHERE role = 'competitor' GROUP BY 1, 2
  ) s GROUP BY term
),
home AS (         -- the node most of the term's pages are labelled with
  SELECT DISTINCT ON (term) term, home
  FROM term_pages GROUP BY term, home ORDER BY term, count(*) DESC, sum(traffic) DESC, home
)
INSERT INTO subcategories (site_id, parent_id, name, source)
SELECT (SELECT client_site_id FROM projects WHERE id = %(project)s), h.home, b.term, 'ai'
FROM best_competitor b JOIN home h USING (term)
WHERE b.traffic >= %(min_traffic)s
  AND NOT EXISTS (SELECT 1 FROM term_pages c WHERE c.term = b.term AND c.role = 'client')
  AND NOT EXISTS (SELECT 1 FROM subcategories x
                  WHERE x.site_id = (SELECT client_site_id FROM projects WHERE id = %(project)s)
                    AND lower(x.name) = lower(b.term))
ON CONFLICT DO NOTHING
"""

# Move every page of an open proposal's term from the proposal's parent onto the proposal (all proposals).
PLACE_PAGES_SQL = """
UPDATE page_subcategories m SET subcategory_id = n.id
FROM subcategories n, page_mappings pm
WHERE n.source <> 'client_site' AND n.dismissed_at IS NULL
  AND m.source = 'ai' AND m.is_primary AND m.subcategory_id = n.parent_id
  AND pm.page_id = m.page_id AND pm.proposed_term = n.name
"""

# Move one proposal's pages back to its parent (before it is dismissed). Param: node.
UNPLACE_PAGES_SQL = """
UPDATE page_subcategories m SET subcategory_id = n.parent_id
FROM subcategories n
WHERE n.id = %(node)s AND n.source <> 'client_site' AND m.subcategory_id = n.id AND m.source = 'ai'
"""


def place_pages(cur) -> int:
    """psycopg cursor: file pages under open proposals. Returns how many labels moved."""
    return cur.execute(PLACE_PAGES_SQL).rowcount


def unplace_pages(cur, node_id: int) -> int:
    return cur.execute(UNPLACE_PAGES_SQL, {"node": node_id}).rowcount


def place_pages_orm(db) -> int:
    """The same through a SQLAlchemy session (the API)."""
    return db.execute(text(PLACE_PAGES_SQL)).rowcount


def unplace_pages_orm(db, node_id: int) -> int:
    return db.execute(text(UNPLACE_PAGES_SQL.replace("%(node)s", ":node")), {"node": node_id}).rowcount

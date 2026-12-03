"""
Proposed subcategories (app/proposals.py has the whole life cycle): list, accept, dismiss, restore.
Accepting = a new_page plan item on the proposed node. It can come from here (POST .../accept) or from
"Add to plan" on its recommendation (POST /projects/{id}/plan-items): both make the same item, the second one gets
409, and the state here is derived from that item, so the action plan and this list can never disagree.
Taking it out of the plan is DELETE /plan-items/{id}.
The database refuses to dismiss a proposal that is in the plan (422) and to plan a dismissed one (422).
"""
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import PlanItem
from app.proposals import place_pages_orm, unplace_pages_orm
from app.routers.common import PROJECT_TREE_CTE, ProjectContext, get_project
from app.schemas import ProposalAccept, ProposalOut, ProposalSite, SubcategoryRef

router = APIRouter(prefix="/projects/{project_id}/proposals", tags=["proposals"])

# Proposals whose parent is in the project's tree (a dismissed one is not in the tree itself, its parent is).
PROPOSALS_SQL = PROJECT_TREE_CTE + """
SELECT n.id, n.name, n.created_at, n.dismissed_at, par.id AS parent_id, par.name AS parent_name,
       coalesce(par.display_name, par.name) AS parent_display_name,
       r.id AS recommendation_id, r.title, r.evidence, r.score,
       pi.id AS plan_item_id
FROM subcategories n
JOIN tree t ON t.id = n.parent_id
JOIN subcategories par ON par.id = n.parent_id
LEFT JOIN LATERAL (
  SELECT id, title, evidence, score FROM current_recommendations
  WHERE project_id = :project_id AND subcategory_id = n.id AND rec_type = 'proposed_subcategory'
  ORDER BY id DESC LIMIT 1
) r ON true
LEFT JOIN LATERAL (
  SELECT id FROM plan_items WHERE project_id = :project_id AND subcategory_id = n.id ORDER BY id LIMIT 1
) pi ON true
WHERE n.source <> 'client_site'
  AND (CAST(:node_id AS bigint) IS NULL OR n.id = :node_id)
  AND (CAST(:include_dismissed AS boolean) OR n.dismissed_at IS NULL)
ORDER BY n.dismissed_at IS NOT NULL, r.score DESC NULLS LAST, n.name
"""

# Each site's pages filed under the proposals (primary AI labels), with its main page.
SITES_SQL = """
SELECT m.subcategory_id, p.site_id, count(*) AS pages,
       count(DISTINCT coalesce(p.collection_key, p.id::text)) AS collections,
       coalesce(sum(st.est_monthly_traffic), 0) AS traffic,
       (array_agg(p.url ORDER BY p.is_filtered IS TRUE, st.est_monthly_traffic DESC NULLS LAST, p.id))[1] AS main_url,
       (array_agg(st.top_keyword ORDER BY p.is_filtered IS TRUE, st.est_monthly_traffic DESC NULLS LAST, p.id))[1]
         AS top_keyword
FROM page_subcategories m
JOIN pages p ON p.id = m.page_id
LEFT JOIN LATERAL (SELECT est_monthly_traffic, top_keyword FROM page_stats WHERE page_id = p.id
                   ORDER BY as_of DESC LIMIT 1) st ON true
WHERE m.subcategory_id = ANY(:ids) AND m.source = 'ai' AND m.is_primary AND p.site_id = ANY(:site_ids)
GROUP BY m.subcategory_id, p.site_id
"""


def _proposals(db: Session, project: ProjectContext, node_id=None, include_dismissed=False) -> list[ProposalOut]:
    rows = db.execute(text(PROPOSALS_SQL), {"project_id": project.id, "node_id": node_id,
                                            "include_dismissed": include_dismissed}).mappings().all()
    per_site = defaultdict(dict)
    if rows:
        for r in db.execute(text(SITES_SQL), {"ids": [r["id"] for r in rows], "site_ids": project.site_ids}).mappings():
            per_site[r["subcategory_id"]][r["site_id"]] = r
    out = []
    for r in rows:
        sites = per_site[r["id"]]
        state = "dismissed" if r["dismissed_at"] else "accepted" if r["plan_item_id"] else "proposed"
        out.append(ProposalOut(
            id=r["id"], name=r["name"], state=state, created_at=r["created_at"], dismissed_at=r["dismissed_at"],
            parent=SubcategoryRef(id=r["parent_id"], name=r["parent_name"], display_name=r["parent_display_name"]),
            recommendation_id=r["recommendation_id"], title=r["title"], evidence=r["evidence"], score=r["score"],
            plan_item_id=r["plan_item_id"],
            sites=[ProposalSite(
                site_id=s, role="client" if s == project.client_site_id else "competitor",
                pages=sites[s]["pages"] if s in sites else 0,
                collections=sites[s]["collections"] if s in sites else 0,
                traffic=sites[s]["traffic"] if s in sites else 0,
                main_url=sites[s]["main_url"] if s in sites else None,
                top_keyword=sites[s]["top_keyword"] if s in sites else None)
                for s in project.site_ids],
        ))
    return out


def _one(db: Session, project: ProjectContext, node_id: int) -> ProposalOut:
    found = _proposals(db, project, node_id=node_id, include_dismissed=True)
    if not found:
        raise HTTPException(404, f"Subcategory {node_id} is not a proposal in project {project.id}")
    return found[0]


@router.get("", response_model=list[ProposalOut])
def list_proposals(project: ProjectContext = Depends(get_project), db: Session = Depends(get_db),
                   include_dismissed: bool = Query(False, description="Also list dismissed proposals")):
    """Open proposals (and dismissed ones on request), the strongest first."""
    return _proposals(db, project, include_dismissed=include_dismissed)


def _evidence(project: ProjectContext, proposal: ProposalOut, site_names: dict) -> str | None:
    """The recommendation's wording, from the proposal's own pages (used when no current recommendation exists)."""
    top = max((s for s in proposal.sites if s.role == "competitor" and s.pages), key=lambda s: s.traffic, default=None)
    if top is None:
        return None
    return (f"{site_names[top.site_id]} ranks with {top.pages} page{'s' if top.pages > 1 else ''}, "
            f"{top.traffic:,} visits a month. Not a type in the taxonomy yet")


@router.post("/{node_id}/accept", response_model=ProposalOut)
def accept_proposal(node_id: int, body: ProposalAccept | None = None, project: ProjectContext = Depends(get_project),
                    db: Session = Depends(get_db)):
    """Put a proposal in the action plan: a new_page item on the proposed node, copied from its current
    recommendation when there is one. Accepting an accepted one is a no-op; a dismissed one is refused (422)."""
    proposal = _one(db, project, node_id)
    if proposal.state == "dismissed":
        raise HTTPException(422, f"{proposal.name} is dismissed; restore it first")
    if proposal.state == "proposed":
        names = dict(db.execute(text("SELECT id, name FROM sites WHERE id = ANY(:ids)"),
                                {"ids": project.site_ids}).all())
        body = body or ProposalAccept()
        db.add(PlanItem(
            project_id=project.id, action_type="new_page", subcategory_id=node_id,
            recommendation_id=proposal.recommendation_id,
            recommendation=body.recommendation or proposal.title or f"Create a category page for {proposal.name}",
            evidence=body.evidence or proposal.evidence or _evidence(project, proposal, names),
            owner=body.owner, source="ai"))
        db.commit()
    return _one(db, project, node_id)


@router.post("/{node_id}/dismiss", response_model=ProposalOut)
def dismiss_proposal(node_id: int, project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """Take a proposal out of the project: it leaves the tree, its pages go back to the parent, and later rules
    runs don't propose it again. Refused (422) while it is in the action plan. Dismissing twice is a no-op."""
    proposal = _one(db, project, node_id)
    if proposal.state != "dismissed":
        db.execute(text("UPDATE subcategories SET dismissed_at = now() WHERE id = :id"), {"id": node_id})
        unplace_pages_orm(db, node_id)
        db.commit()
    return _one(db, project, node_id)


@router.post("/{node_id}/restore", response_model=ProposalOut)
def restore_proposal(node_id: int, project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    """Undo a dismissal: the proposal is back in the tree with its pages. Restoring an open one is a no-op."""
    proposal = _one(db, project, node_id)
    if proposal.state == "dismissed":
        db.execute(text("UPDATE subcategories SET dismissed_at = NULL WHERE id = :id"), {"id": node_id})
        place_pages_orm(db)
        db.commit()
    return _one(db, project, node_id)

"""
Action plan: the one thing users edit. Uses the ORM (simple single-table writes).
The database triggers still check the rules (subcategory/page must belong to the client).
"""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import PlanItem
from app.routers.common import ProjectContext, get_project
from app.schemas import PlanItemCreate, PlanItemOut, PlanItemUpdate

router = APIRouter(tags=["plan"])


@router.get("/projects/{project_id}/plan-items", response_model=list[PlanItemOut])
def list_plan_items(project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    return db.scalars(select(PlanItem).where(PlanItem.project_id == project.id)
                      .order_by(PlanItem.status, PlanItem.created_at)).all()


@router.post("/projects/{project_id}/plan-items", response_model=PlanItemOut, status_code=201)
def add_plan_item(body: PlanItemCreate, project: ProjectContext = Depends(get_project),
                  db: Session = Depends(get_db)):
    """'Add to plan'. With recommendation_id, everything is copied from that recommendation (source='ai')."""
    if body.recommendation_id is not None:
        rec = db.execute(text("""
            SELECT * FROM current_recommendations WHERE id = :id AND project_id = :project_id"""),
            {"id": body.recommendation_id, "project_id": project.id}).mappings().first()
        if rec is None:
            raise HTTPException(404, f"Recommendation {body.recommendation_id} is not current in this project")
        item = PlanItem(
            project_id=project.id, recommendation_id=rec["id"], action_type=rec["action_type"],
            subcategory_id=rec["subcategory_id"], proposed_name=rec["proposed_name"],
            page_id=None if rec["action_type"] == "new_page" else rec["page_id"],
            recommendation=body.recommendation or rec["title"], evidence=body.evidence or rec["evidence"],
            owner=body.owner, source="human" if rec["source"] == "human" else "ai")
    else:
        missing = [f for f in ("action_type", "subcategory_id", "recommendation") if getattr(body, f) is None]
        if missing:
            raise HTTPException(422, f"Without recommendation_id these are required: {', '.join(missing)}")
        item = PlanItem(project_id=project.id, action_type=body.action_type, subcategory_id=body.subcategory_id,
                        proposed_name=body.proposed_name, page_id=body.page_id,
                        recommendation=body.recommendation, evidence=body.evidence, owner=body.owner,
                        source="human")
    db.add(item)
    db.commit()            # constraint / trigger errors surface here -> 409 / 422 (see main.py)
    db.refresh(item)
    return item


def _get_item(db: Session, item_id: int) -> PlanItem:
    item = db.get(PlanItem, item_id)
    if item is None:
        raise HTTPException(404, f"Plan item {item_id} not found")
    return item


@router.patch("/plan-items/{item_id}", response_model=PlanItemOut)
def update_plan_item(item_id: int, body: PlanItemUpdate, db: Session = Depends(get_db)):
    """Change status / owner / text. Only the fields you send are changed."""
    item = _get_item(db, item_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()            # the trigger refreshes updated_at
    db.refresh(item)
    return item


@router.delete("/plan-items/{item_id}", status_code=204)
def remove_plan_item(item_id: int, db: Session = Depends(get_db)):
    """'Remove from plan'. The recommendation it came from stays; in_plan just turns false again."""
    db.delete(_get_item(db, item_id))
    db.commit()
    return Response(status_code=204)

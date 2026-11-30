"""What the AI/rules suggest. Reads the current_recommendations view (newest finished run + human rows)."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import ProjectContext, get_project
from app.schemas import SubcategoryRef, RecommendationOut

router = APIRouter(prefix="/projects/{project_id}/recommendations", tags=["recommendations"])


@router.get("", response_model=list[RecommendationOut])
def list_recommendations(
    project: ProjectContext = Depends(get_project),
    db: Session = Depends(get_db),
    rec_type: Optional[str] = Query(None, description="content_gap | structure | page_fix | proposed_subcategory"),
    subcategory_id: Optional[int] = None,
):
    rows = db.execute(text("""
        SELECT r.*, c.name AS subcategory_name
        FROM current_recommendations r JOIN subcategories c ON c.id = r.subcategory_id
        WHERE r.project_id = :project_id
          AND (CAST(:rec_type AS text) IS NULL OR r.rec_type = :rec_type)
          AND (CAST(:subcategory_id AS bigint) IS NULL OR r.subcategory_id = :subcategory_id)
        ORDER BY r.score DESC NULLS LAST, r.id"""),
        {"project_id": project.id, "rec_type": rec_type, "subcategory_id": subcategory_id}).mappings().all()
    return [RecommendationOut(
        id=r["id"], rec_type=r["rec_type"], action_type=r["action_type"],
        subcategory=SubcategoryRef(id=r["subcategory_id"], name=r["subcategory_name"]),
        page_id=r["page_id"], proposed_name=r["proposed_name"], title=r["title"], evidence=r["evidence"],
        score=r["score"], source=r["source"], status=r["status"], details=r["details"],
        in_plan=r["in_plan"], run_id=r["run_id"]) for r in rows]

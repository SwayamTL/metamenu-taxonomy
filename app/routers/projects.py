from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Subcategory, Project, Site
from app.routers.common import ProjectContext, get_project
from app.schemas import SubcategoryRef, ProjectOut, SiteOut

router = APIRouter(prefix="/projects", tags=["projects"])


def _site(db: Session, site_id: int) -> SiteOut:
    s = db.get(Site, site_id)
    return SiteOut(id=s.id, domain_name=s.domain_name, name=s.name)


def _project_out(db: Session, p: ProjectContext) -> ProjectOut:
    root = db.get(Subcategory, p.root_subcategory_id)
    return ProjectOut(
        id=p.id, name=p.name,
        client=_site(db, p.client_site_id),
        competitors=[_site(db, s) for s in p.competitor_site_ids],
        root_subcategory=SubcategoryRef(id=root.id, name=root.name),
    )


@router.get("", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db)):
    ids = db.scalars(select(Project.id).order_by(Project.id)).all()
    return [_project_out(db, get_project(i, db)) for i in ids]


@router.get("/{project_id}", response_model=ProjectOut)
def read_project(project: ProjectContext = Depends(get_project), db: Session = Depends(get_db)):
    return _project_out(db, project)

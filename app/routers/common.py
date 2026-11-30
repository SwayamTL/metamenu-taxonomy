"""Pieces every project-scoped endpoint needs."""
from dataclasses import dataclass

from fastapi import Depends, HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Project, ProjectCompetitor

# Every subcategory under the project's root, at any depth (same idea as the project_pages view).
PROJECT_TREE_CTE = """
WITH RECURSIVE tree AS (
  SELECT c.id, c.parent_id, c.name, 0 AS level
  FROM subcategories c JOIN projects p ON p.root_subcategory_id = c.id
  WHERE p.id = :project_id
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.level + 1
  FROM tree t JOIN subcategories c ON c.parent_id = t.id
)
"""

# Newest stats row per keyword: "the latest snapshot" without hard-coding a date.
LATEST_KEYWORD_STATS_CTE = """
latest_stats AS (
  SELECT DISTINCT ON (keyword_id) keyword_id, as_of, search_volume
  FROM keyword_stats ORDER BY keyword_id, as_of DESC
)
"""


@dataclass
class ProjectContext:
    id: int
    name: str
    client_site_id: int
    root_subcategory_id: int
    competitor_site_ids: list[int]

    @property
    def site_ids(self) -> list[int]:
        return [self.client_site_id, *self.competitor_site_ids]


def get_project(project_id: int, db: Session = Depends(get_db)) -> ProjectContext:
    """Dependency: load the project or answer 404. Use it on every /projects/{project_id}/... route."""
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail=f"Project {project_id} not found")
    competitors = db.scalars(
        select(ProjectCompetitor.competitor_site_id)
        .where(ProjectCompetitor.project_id == project_id)
        .order_by(ProjectCompetitor.competitor_site_id)
    ).all()
    return ProjectContext(project.id, project.name, project.client_site_id,
                          project.root_subcategory_id, list(competitors))


def ensure_subcategory_in_project(db: Session, project: ProjectContext, subcategory_id: int) -> None:
    found = db.execute(text(PROJECT_TREE_CTE + "SELECT 1 FROM tree WHERE id = :subcategory_id"),
                       {"project_id": project.id, "subcategory_id": subcategory_id}).first()
    if found is None:
        raise HTTPException(status_code=404, detail=f"Subcategory {subcategory_id} is not in project {project.id}")

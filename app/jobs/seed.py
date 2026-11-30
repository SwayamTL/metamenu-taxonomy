"""
Run the seed files in seeds/ (data, not schema), e.g. the first project.

Usage:
    python -m app.jobs.seed                      # every seeds/*.sql, in name order
    python -m app.jobs.seed seeds/seed_projects.sql

Seeds need the loaders to have run first (they look things up by name). They are re-runnable.
"""
import sys
from pathlib import Path

import psycopg

from app.config import settings

SEEDS_DIR = Path(__file__).resolve().parents[2] / "seeds"


def run(paths: list[Path]) -> None:
    # autocommit: each seed file manages its own BEGIN/COMMIT
    with psycopg.connect(settings.database_url, autocommit=True) as conn:
        for path in paths:
            conn.execute(path.read_text(encoding="utf-8"))   # no params: '%' and ':' are just text
            print(f"seeded {path.name}")


if __name__ == "__main__":
    run([Path(p) for p in sys.argv[1:]] or sorted(SEEDS_DIR.glob("*.sql")))

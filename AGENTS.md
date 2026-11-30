# AGENTS.md: working in this repo

The schema, the data, and how the backend fits together are in [`docs/DESIGN.md`](docs/DESIGN.md).
Read it first. This file covers only the repo's own conventions.

## Commands
- Build schema: `uv run alembic upgrade head` · check models match the DB: `uv run alembic check`
- Serve: `uv run uvicorn app.main:app --reload` · test: `uv run pytest -q` (needs a loaded DB)
- Load data: `uv run python -m app.loaders.<name> <file>` · rules: `uv run python -m app.jobs.run_rules <project_id>`

## Conventions
- **Names:** lowercase snake_case, plural tables, join tables named after what they hold (`page_subcategories`, never `_map`).
  The taxonomy is "subcategory" everywhere (table, columns, classes, API). Input-file fields keep their own names.
- **Never edit `migrations/sql/*.sql` or `0001_baseline.py`.** Change the schema with a new Alembic revision,
  and update `app/models.py` in the same change. `alembic check` must stay clean.
- Triggers, views and CHECK constraints are invisible to autogenerate: write them with `op.execute`.
- The database enforces the rules (constraints + triggers). The API doesn't re-implement them. It lets
  the DB refuse, and `main.py` turns that into 409 (duplicate) / 422 (rule broken).
- Reporting reads (trees, aggregates, gaps) use plain SQL in `text()`. Single-table writes use the ORM.
  Every project-scoped route depends on `get_project` (404 if missing) and scopes to that project's
  subcategory tree (`PROJECT_TREE_CTE`) and sites (client + competitors).
- "Latest data" is always derived (newest `as_of` per row), never a hard-coded date.
- Loaders validate the whole file first, then write in one transaction. They're re-runnable and replace only what the file covers.
- Data files (`*.jsonl`, `*.csv`) and `.env` never go in git.
- Python 3.10 compatible (the dev machine runs 3.10).

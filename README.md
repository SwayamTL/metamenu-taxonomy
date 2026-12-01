# Metamenu backend

Category-page SEO analysis for retailers: compares a client's category pages (Target) with its
competitors' (Best Buy, Walmart). Shows content gaps, structure issues and keyword gaps, and keeps an action plan.

Stack: **PostgreSQL 16 · SQLAlchemy 2 · Alembic · FastAPI · psycopg 3**. Python 3.10+.

The full design (every table, where its data comes from, how they connect, how the backend flows)
is in **[`docs/DESIGN.md`](docs/DESIGN.md)**.

## Layout

```
app/
  config.py          settings from .env (DATABASE_URL, taxonomy)
  db.py              engine + per-request session
  models.py          SQLAlchemy mirror of the tables (used by the API and by Alembic autogenerate)
  schemas.py         Pydantic shapes the API sends/accepts
  main.py            FastAPI app, routers, DB-error -> HTTP mapping, /health
  routers/           one file per screen: projects, subcategories, keywords, competitors,
                     recommendations, plan_items (+ common.py: project lookup, shared SQL)
  loaders/           CLI: load raw/label files into the DB (pages, subcategories, golden/ai matches,
                     page_types, keywords)
  jobs/              CLI: seed (seeds/*.sql), run_rules (generate recommendations)
migrations/
  versions/0001_baseline.py   runs migrations/sql/001..010 (the hand-built, tested schema)
  sql/                        those SQL files: never edit, add new Alembic revisions instead
seeds/               data that isn't loaded from files (the first project)
tests/               API tests against a real loaded database
```

## Run it

```bash
cp .env.example .env                      # edit DATABASE_URL if needed
docker compose up -d                      # or use your own Postgres 16
uv sync                                   # creates .venv with everything in pyproject.toml
uv run alembic upgrade head               # build the schema
```

Built a database earlier with the old `db/*.sql` files? It uses the old table names (`categories`,
`page_category_map`, ...), so **drop it and rebuild** with the commands here. `alembic stamp` would lie about it.

Load data (paths relative to `metamenu-taxanomy/`, data lives one folder up), in this order:

```bash
uv run python -m app.loaders.pages ../bestbuy_pages_all.jsonl bestbuy.com "Best Buy"
uv run python -m app.loaders.pages ../target_pages_all.jsonl  target.com  "Target"
uv run python -m app.loaders.pages "../pages_all(Walmart).jsonl" walmart.com "Walmart"
uv run python -m app.loaders.subcategories ../target_tree_kitchen_appliances.csv target.com   # the tree (python3 ../scripts/build_tree.py rebuilds it)
uv run python -m app.loaders.golden_matches ../golden/v2/golden_v2_fixed.jsonl
uv run python -m app.loaders.ai_matches "../pages_all(BestBuy)_categorized.jsonl"
uv run python -m app.loaders.ai_matches "../pages_all(Target)_categorized.jsonl"
uv run python -m app.loaders.ai_matches "../pages_all (walmart)_categorized.jsonl"
uv run python -m app.loaders.page_types golden ../golden/v2/golden_v2_fixed.jsonl
uv run python -m app.loaders.keywords ../keywords/out/export/keywords.csv
uv run python -m app.loaders.site_stats ../sites/raw/historical_rank_overview/*.json   # fetch first: python3 ../scripts/site_history.py
uv run python -m app.jobs.seed            # the first project (needs the data above)
uv run python -m app.jobs.run_rules 1     # recommendations for project 1
```

Every loader is re-runnable and checks the whole file before writing anything.

Serve and test:

```bash
uv run uvicorn app.main:app --reload      # http://localhost:8000/docs
uv run pytest -q                          # needs a loaded database
```

## Changing the schema

1. Edit `app/models.py`.
2. `uv run alembic revision --autogenerate -m "add site_stats"`, then **read the file it made**.
   Autogenerate doesn't see CHECK constraints, triggers or views: write those by hand with `op.execute(...)`.
3. `uv run alembic upgrade head`, then `uv run alembic check`. It should say "No new upgrade operations detected".

## Endpoints

| Method | Path | Screen |
|---|---|---|
| GET | `/projects`, `/projects/{id}` | project switcher |
| GET | `/projects/{id}/subcategories` | Categories screen (flat subcategory tree + per-site coverage + keyword summary) |
| GET | `/projects/{id}/subcategories/{subcategory_id}` | Subcategory (pages per site) |
| GET | `/projects/{id}/keywords?subcategory_id=&only_gaps=&limit=&offset=` | keyword gaps / unmapped queries |
| GET | `/projects/{id}/competitors` | Competitors (from mapped pages + rankings) |
| GET | `/projects/{id}/recommendations?rec_type=&subcategory_id=` | suggestions + "in plan" flag |
| GET/POST | `/projects/{id}/plan-items` | Action plan list / "Add to plan" |
| PATCH/DELETE | `/plan-items/{item_id}` | change status/owner, "Remove from plan" |
| GET | `/health` | API + DB up |

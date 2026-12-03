# Metamenu backend

Category-page SEO analysis for retailers: compares a client's category pages with its competitors'.
Current goal: **Target – Baby Products vs Walmart** (switched from Target – Kitchen Appliances vs Best Buy + Walmart
on 2026-12-03). Shows category priorities, content gaps, structure issues and proposed subcategories, and keeps an action plan.

> The Baby build lives in the database `metamenu_baby` (the `.env` default); the Kitchen build stays in `metamenu`.
> **[`docs/BABY_PLAN.md`](docs/BABY_PLAN.md)** has the data audit, the screen wiring, what was built and what is left.

Stack: **PostgreSQL 16 · SQLAlchemy 2 · Alembic · FastAPI · psycopg 3**. Python 3.10+.

The full design (every table, where its data comes from, how they connect, how the backend flows)
is in **[`docs/DESIGN.md`](docs/DESIGN.md)**. What changes for Baby: **[`docs/BABY_PLAN.md`](docs/BABY_PLAN.md)**.

## Layout

```
app/
  config.py          settings from .env (DATABASE_URL, taxonomy)
  db.py              engine + per-request session
  models.py          SQLAlchemy mirror of the tables (used by the API and by Alembic autogenerate)
  schemas.py         Pydantic shapes the API sends/accepts
  main.py            FastAPI app, routers, DB-error -> HTTP mapping, /health
  routers/           one file per screen: projects, subcategories, keywords, competitors, overview,
                     recommendations, plan_items, proposals (+ common.py: project lookup, shared SQL)
  proposals.py       proposed subcategories: create, file pages under them, move them back (rules job, loader, API)
  loaders/           CLI: load raw/label files into the DB. Baby: semrush_pages, subcategories, mappings, raw_scrape.
                     Kitchen: pages, subcategories, golden/ai matches, page_types, keywords. Both: site_stats
  jobs/              CLI: seed (seeds/*.sql), run_rules (generate recommendations)
migrations/
  versions/0001_baseline.py   runs migrations/sql/001..010 (the hand-built, tested schema); 0002-0005 after it
  sql/                        those SQL files: never edit, add new Alembic revisions instead
seeds/               data that isn't loaded from files (the Baby project; legacy/ has the Kitchen one)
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

Load data (paths relative to `metamenu-taxanomy/`, data lives one folder up).

**Baby Products (current).** Use an empty database of its own (`DATABASE_URL=…/metamenu_baby`, `TAXONOMY_ROOT=Baby Products`
in `.env`): 664 Baby URLs are also in the Kitchen crawl, and `pages.url` is unique. A new database needs a superuser:
`createdb -O metamenu metamenu_baby`, then `uv run alembic upgrade head`.

```bash
B="../New Data (Baby Category)"; M="$B/baby_category_mappings"
uv run python -m app.loaders.semrush_pages "$M/output_target/fact_pages.csv"  target.com  "Target"   # pages + SEMrush stats
uv run python -m app.loaders.semrush_pages "$M/output_walmart/fact_pages.csv" walmart.com "Walmart"
uv run python -m app.loaders.subcategories "$M/output_target/dim_taxonomy.csv" target.com          # the 368-node taxonomy
uv run python -m app.loaders.mappings "$B/baby-20261203T071958Z.jsonl"   # labels, verdicts, facets, page types, node URLs
S="$B/raw_scraped_data"   # which schema.org types each page has (Subcategory audit tab); resume files after the first pass
uv run python -m app.loaders.raw_scrape "$S/results_target.jsonl" "$S/results_target_resume_20261203.jsonl" "$S/results_walmart.jsonl" "$S/results_walmart_resume_20261203.jsonl"
uv run python -m app.jobs.seed            # Target – Baby Products vs Walmart
uv run python -m app.jobs.run_rules 1     # proposal nodes, content gaps, structure moves, proposed subcategories
```

**Kitchen Appliances (legacy, database `metamenu`).** Set `DATABASE_URL=…/metamenu` and `TAXONOMY_ROOT=Kitchen Appliances`;
the seed is `seeds/legacy/seed_projects_kitchen.sql`. Files are in `../Old Data/`:

```bash
O="../Old Data"
uv run python -m app.loaders.pages "$O/bestbuy_pages_all.jsonl" bestbuy.com "Best Buy"
uv run python -m app.loaders.pages "$O/target_pages_all.jsonl" target.com  "Target"
uv run python -m app.loaders.pages "$O/pages_all(Walmart).jsonl" walmart.com "Walmart"
uv run python -m app.loaders.subcategories "$O/target_tree_kitchen_appliances.csv" target.com   # the tree (python3 ../scripts/build_tree.py rebuilds it)
uv run python -m app.loaders.golden_matches "$O/golden/v2/golden_v2_fixed.jsonl"
uv run python -m app.loaders.ai_matches "$O/pages_all(BestBuy)_categorized.jsonl"
uv run python -m app.loaders.ai_matches "$O/pages_all(Target)_categorized.jsonl"
uv run python -m app.loaders.ai_matches "$O/pages_all (walmart)_categorized.jsonl"
uv run python -m app.loaders.page_types golden "$O/golden/v2/golden_v2_fixed.jsonl"
uv run python -m app.loaders.keywords "$O/keywords/out/export/keywords.csv"
uv run python -m app.loaders.site_stats ../sites/raw/historical_rank_overview/*.json   # fetch first: python3 ../scripts/site_history.py
uv run python -m app.jobs.seed seeds/legacy/seed_projects_kitchen.sql   # the Kitchen project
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
| GET | `/projects/{id}/overview?site_id=&months=` | Overview (site_stats: KPIs, monthly chart) |
| GET | `/projects/{id}/subcategories` | All categories, Category, sidebar (flat tree + per-site coverage + status + keyword summary) |
| GET | `/projects/{id}/subcategories/{subcategory_id}` | Subcategory (pages per site, positions) |
| GET | `/projects/{id}/subcategories/{subcategory_id}/page-rows` | Subcategory's page-level table |
| GET | `/projects/{id}/keywords?subcategory_id=&only_gaps=&limit=&offset=` | keyword gaps / unmapped queries |
| GET | `/projects/{id}/competitors` | Competitors (mapped pages, rankings, latest site_stats) |
| GET | `/projects/{id}/recommendations?rec_type=&subcategory_id=` | suggestions + "in plan" flag |
| GET/POST | `/projects/{id}/plan-items` | Action plan list / "Add to plan" |
| GET | `/projects/{id}/proposals?include_dismissed=` | Proposed subcategories (state, evidence, per-site pages) |
| POST | `/projects/{id}/proposals/{node_id}/accept` · `/dismiss` · `/restore` | Accept into the plan, dismiss, undo a dismissal |
| PATCH/DELETE | `/plan-items/{item_id}` | change status/owner, "Remove from plan" |
| GET | `/health` | API + DB up |

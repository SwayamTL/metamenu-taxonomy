# Metamenu backend

Category-page SEO analysis for retailers: compares a client's category pages with its competitors'.
Current goal: **Target – Baby Products vs Walmart** (switched from Target – Kitchen Appliances vs Best Buy + Walmart
on 2026-12-03). Shows category priorities, content gaps, structure issues and proposed subcategories, and keeps an action plan.

> The Baby build lives in the database `metamenu_baby` (the `.env` default); the Kitchen build stays in `metamenu`.
> **[`docs/BABY_PLAN.md`](docs/BABY_PLAN.md)** has the data audit, the screen wiring, what was built and what is left.

Stack: **PostgreSQL 16 · SQLAlchemy 2 · Alembic · FastAPI · psycopg 3**. Python 3.10+.

The full design (every table, where its data comes from, how they connect, how the backend flows)
is in **[`docs/DESIGN.md`](docs/DESIGN.md)**. What changes for Baby: **[`docs/BABY_PLAN.md`](docs/BABY_PLAN.md)**.

## Structure

```
metamenu-taxanomy/
├── app/                      the backend (FastAPI)
│   ├── config.py             settings from .env (DATABASE_URL, taxonomy)
│   ├── db.py                 engine + per-request session
│   ├── models.py             SQLAlchemy mirror of the tables (used by the API and by Alembic autogenerate)
│   ├── schemas.py            Pydantic shapes the API sends/accepts
│   ├── main.py               FastAPI app, routers, DB-error -> HTTP mapping, /health
│   ├── routers/              one file per screen: projects, subcategories, keywords, competitors, overview,
│   │                         recommendations, plan_items, proposals, schema_markup (+ common.py: project lookup, shared SQL)
│   ├── proposals.py          proposed subcategories: create, file pages under them, move them back
│   ├── topics.py             the Subcategory screen's page-level rows
│   ├── loaders/              CLI: load one kind of input file into the DB. Baby: semrush_pages, subcategories,
│   │                         mappings, raw_scrape, site_sheet. Kitchen: pages, subcategories, golden/ai matches,
│   │                         page_types, keywords, site_stats
│   └── jobs/                 CLI: seed (seeds/*.sql), run_rules (recommendations), checks
├── migrations/
│   ├── versions/             0001_baseline runs sql/001..010 (the hand-built, tested schema); 0002+ after it
│   └── sql/                  those SQL files: never edit, add new Alembic revisions instead
├── seeds/                    data that isn't loaded from files (the Baby project; legacy/ has the Kitchen one)
├── scripts/
│   ├── load_baby.sh          builds the Baby database from data/ (every loader, in order)
│   ├── load_kitchen.sh       the same for the legacy Kitchen database
│   ├── site_history.py       fetches site history from DataForSEO into data/sites/ (paid, cached)
│   └── build_tree.py         rebuilds the Kitchen tree CSV in data/kitchen/taxonomy/
├── tests/                    API tests against a real loaded database
├── design/                   the frontend (React, pnpm workspace): see design/README.md
├── docs/                     DESIGN.md (every table and where its data comes from), BABY_PLAN.md, SCHEMA_MARKUP_PLAN.md
└── data/                     every input file. NOT in git (big, some client data), except:
    ├── README.md             what each file is, where it came from, which loader reads it
    ├── CHECKSUMS.sha256      checks a copy of data/ is complete and unchanged
    ├── baby/                 Target – Baby Products vs Walmart (current)
    │   ├── taxonomy/         Baby_Products_Taxonomy.xlsx (as delivered)
    │   ├── mapper/           baby-20261203T071958Z.jsonl (labels per URL)
    │   ├── workbooks/        output_target/, output_walmart/ (fact_pages.csv, dim_taxonomy.csv, …), output_compare/
    │   └── raw_scrape/       results_{target,walmart}[_resume_20261203].jsonl
    ├── sites/                historical_rank_overview/*.json (DataForSEO site history, both builds)
    ├── kitchen/              Target – Kitchen Appliances vs Best Buy + Walmart (legacy)
    │   └── pages/ ai_labels/ taxonomy/ golden/ keywords/
    └── reference/            the design canvas export (HTML)
```

Every command below runs from this folder (`metamenu-taxanomy/`). Data paths are relative to it.

## Reproduce from scratch

You need: Docker (or your own PostgreSQL 16), [uv](https://docs.astral.sh/uv/), Node 20+ with pnpm for the frontend,
and a copy of the `data/` folder (ask the team; it isn't in git).

```bash
cp .env.example .env                      # DATABASE_URL, TAXONOMY_ROOT; DataForSEO login only for scripts/site_history.py
docker compose up -d                      # Postgres 16 on :5432, user/password metamenu
uv sync                                   # creates .venv with everything in pyproject.toml
(cd data && shasum -a 256 -c --quiet CHECKSUMS.sha256 && echo "data/ complete")
```

**Baby Products (current).** Use an empty database of its own: 664 Baby URLs are also in the Kitchen crawl, and
`pages.url` is unique. Set `DATABASE_URL=…/metamenu_baby` and `TAXONOMY_ROOT=Baby Products` in `.env`, then:

```bash
docker compose exec db createdb -U metamenu metamenu_baby   # or: createdb -O metamenu metamenu_baby
scripts/load_baby.sh                      # migrations + every loader in order + seed + rules
```

`scripts/load_baby.sh` runs exactly these steps (each re-runnable; order matters):

```bash
uv run alembic upgrade head
W=data/baby/workbooks
uv run python -m app.loaders.semrush_pages "$W/output_target/fact_pages.csv"  target.com  "Target"   # pages + SEMrush stats
uv run python -m app.loaders.semrush_pages "$W/output_walmart/fact_pages.csv" walmart.com "Walmart"
uv run python -m app.loaders.subcategories "$W/output_target/dim_taxonomy.csv" target.com          # the 368-node taxonomy
uv run python -m app.loaders.mappings data/baby/mapper/baby-20261203T071958Z.jsonl   # labels, verdicts, facets, page types, node URLs
S=data/baby/raw_scrape   # which schema.org types each page has (Subcategory audit tab); resume files after the first pass
uv run python -m app.loaders.raw_scrape "$S/results_target.jsonl" "$S/results_target_resume_20261203.jsonl" "$S/results_walmart.jsonl" "$S/results_walmart_resume_20261203.jsonl"
uv run python -m app.loaders.site_sheet data/sites/overview/target.com_2024-11_2026-11.csv target.com  # Overview: the team's site sheet (Ahrefs)
uv run python -m app.jobs.seed            # Target – Baby Products vs Walmart
uv run python -m app.jobs.run_rules 1     # proposal nodes, content gaps, structure moves, proposed subcategories
```

**Kitchen Appliances (legacy, database `metamenu`).** The seed is `seeds/legacy/seed_projects_kitchen.sql`.
The script sets `TAXONOMY_ROOT=Kitchen Appliances` itself and needs the database named explicitly:

```bash
DATABASE_URL=postgresql://metamenu:metamenu@localhost:5432/metamenu scripts/load_kitchen.sh
```

It runs `pages` (Best Buy, Target, Walmart from `data/kitchen/pages/`), `subcategories`
(`data/kitchen/taxonomy/target_tree_kitchen_appliances.csv`; `python3 scripts/build_tree.py` rebuilds it),
`golden_matches` and `page_types golden` (`data/kitchen/golden/v2/golden_v2_fixed.jsonl`), `ai_matches`
(`data/kitchen/ai_labels/`), `keywords` (`data/kitchen/keywords/out/export/keywords.csv`), `site_stats`
(`data/sites/historical_rank_overview/*.json`; fetch newer months with `python3 scripts/site_history.py`), the seed and the rules.

Built a database earlier with the old `db/*.sql` files? It uses the old table names (`categories`,
`page_category_map`, ...), so **drop it and rebuild** with the commands here. `alembic stamp` would lie about it.

Every loader is re-runnable and checks the whole file before writing anything.

Serve and test:

```bash
uv run uvicorn app.main:app --reload      # http://localhost:8000/docs
uv run pytest -q                          # needs a loaded database
cd design && pnpm install && pnpm dev     # the frontend on http://localhost:5173 (talks to the API on :8000)
```

### Hosting

The app is three parts: PostgreSQL, the API (`uv run uvicorn app.main:app --host 0.0.0.0 --port 8000`, no `--reload`)
and the frontend (`cd design && pnpm build`, then serve `design/apps/web/dist/` as static files). The frontend calls
the API at `/api/…` on its own origin, so the web server must forward `/api/*` to the API with the `/api` prefix
removed (what the Vite dev proxy does in `design/apps/web/vite.config.ts`). On the server:
clone the repo, copy `data/` next to the code, check it against `CHECKSUMS.sha256`, set `DATABASE_URL` in `.env`,
and run `scripts/load_baby.sh` once. The data is only needed to build the database; the running API reads the database alone.

**The MVP test link on Render alone** (one free web service + one free PostgreSQL, no login, from `render.yaml`):
step by step in [`docs/DEPLOY_RENDER.md`](docs/DEPLOY_RENDER.md). The service is `Dockerfile.render`: `app/serve.py`
serves the built frontend at `/` and the API at `/api` from one process.
**Or Netlify + Render + Supabase:** step by step in [`docs/DEPLOY.md`](docs/DEPLOY.md).
The API ships as the `Dockerfile` in the repo root; the frontend's build and `/api` proxy are in `design/netlify.toml`.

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

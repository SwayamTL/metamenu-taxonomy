# AGENTS.md: working in this repo

The schema, the data, and how the backend fits together are in [`docs/DESIGN.md`](docs/DESIGN.md).
Read it first. This file covers only the repo's own conventions.

**Current goal (since 2026-12-03): Target – Baby Products vs Walmart** (Walmart is the only competitor). The Baby build
(revisions 0005–0006, loaders `semrush_pages` / `subcategories` / `mappings`, proposals in `app/proposals.py`) is in the database `metamenu_baby`, the `.env`
default; the Kitchen build stays in `metamenu`. Code must keep working for both: a tree without `product_type_id`s
(Kitchen) falls back to the old rules. [`docs/BABY_PLAN.md`](docs/BABY_PLAN.md): data audit, screen wiring, decisions, what's left.

## Commands
- Build schema: `uv run alembic upgrade head` · check models match the DB: `uv run alembic check`
- Serve: `uv run uvicorn app.main:app --reload` · test: `uv run pytest -q` (needs a loaded DB; Baby-only, keyword and
  `site_stats` tests skip when that data isn't there)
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
- Data files (`*.jsonl`, `*.csv`) and `.env` never go in git. Every input file lives in `data/` (git-ignored except
  `data/README.md` and `data/CHECKSUMS.sha256`): `data/baby/`, `data/kitchen/`, `data/sites/`. A new file goes there,
  gets a row in `data/README.md`, and the checksums are rebuilt (command in that README). Code never hard-codes a
  data path: loaders take paths as arguments; only `scripts/` and `tests/` name files in `data/`.
- Python 3.10 compatible (the dev machine runs 3.10).

## Frontend (`design/`)
Commands run from `design/`: `pnpm dev`, `pnpm test` (Vitest, includes axe checks of every screen),
`pnpm typecheck`, `pnpm lint`, `pnpm build` (fails over the bundle budget), `pnpm --filter web e2e`
(Playwright in the installed Chrome; needs the API on :8000 with data). `design/README.md` has the details.
- **API types are generated.** Change `app/schemas.py`, then run `pnpm gen:api` and fix what TypeScript
  flags. Never edit `apps/web/src/api/schema.d.ts`. Prefer `Literal[...]` over `str` in schemas: the
  frontend gets the exact values.
- **Server data goes through TanStack Query.** Every read is a query option in `api/queries.ts` (one
  cache key per resource); components never call `fetch` or `http` directly. Writes are mutations in
  `api/mutations.ts`: update the cache at once, roll back with a toast on error, and invalidate only
  the keys that changed.
- **View state lives in the URL** (`useUrlState`: filters, tabs, sorts, picked metric); per-viewer
  preferences in `useLocalPref`; everything else in component state.
- **One rule per business concept.** Who leads and the traffic gap are in `domain/compare.ts`; plan
  vocabulary in `domain/plan.ts`. Screens use them, never their own copy.
- **New screen:** add it to `app/screens.ts` (code + first data) and a route in `app/router.tsx`;
  links to it prefetch with `usePrefetchScreen`/`usePrefetchProps`.
- **Sample data is always labelled** on screen ("Sample data" pill or callout) until real data exists.

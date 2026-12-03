#!/usr/bin/env bash
# Build the legacy Kitchen Appliances database from data/ (Target vs Best Buy + Walmart).
#
#   DATABASE_URL=postgresql://metamenu:metamenu@localhost:5432/metamenu scripts/load_kitchen.sh
#
# DATABASE_URL must be given explicitly so this never loads Kitchen data into the Baby database (.env default).
# Every step is re-runnable.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?set DATABASE_URL to the Kitchen database, e.g. …/metamenu}"
export DATABASE_URL TAXONOMY_DOMAIN=target.com TAXONOMY_ROOT="Kitchen Appliances"
K=data/kitchen

(cd data && shasum -a 256 -c --quiet CHECKSUMS.sha256) || { echo "data/ is incomplete or changed (see data/README.md)"; exit 1; }

uv run alembic upgrade head
uv run python -m app.loaders.pages "$K/pages/bestbuy_pages_all.jsonl" bestbuy.com "Best Buy"
uv run python -m app.loaders.pages "$K/pages/target_pages_all.jsonl" target.com  "Target"
uv run python -m app.loaders.pages "$K/pages/pages_all(Walmart).jsonl" walmart.com "Walmart"
uv run python -m app.loaders.subcategories "$K/taxonomy/target_tree_kitchen_appliances.csv" target.com   # scripts/build_tree.py rebuilds it
uv run python -m app.loaders.golden_matches "$K/golden/v2/golden_v2_fixed.jsonl"
uv run python -m app.loaders.ai_matches "$K/ai_labels/pages_all(BestBuy)_categorized.jsonl"
uv run python -m app.loaders.ai_matches "$K/ai_labels/pages_all(Target)_categorized.jsonl"
uv run python -m app.loaders.ai_matches "$K/ai_labels/pages_all (walmart)_categorized.jsonl"
uv run python -m app.loaders.page_types golden "$K/golden/v2/golden_v2_fixed.jsonl"
uv run python -m app.loaders.keywords "$K/keywords/out/export/keywords.csv"
uv run python -m app.loaders.site_stats data/sites/historical_rank_overview/*.json   # fetch first: python3 scripts/site_history.py
uv run python -m app.jobs.seed seeds/legacy/seed_projects_kitchen.sql   # the Kitchen project
uv run python -m app.jobs.run_rules 1     # recommendations for project 1

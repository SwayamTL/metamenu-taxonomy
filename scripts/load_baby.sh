#!/usr/bin/env bash
# Build the Baby Products database from data/ (Target – Baby Products vs Walmart).
#
#   scripts/load_baby.sh                  # uses DATABASE_URL from .env (…/metamenu_baby)
#   DATABASE_URL=postgresql://…/other scripts/load_baby.sh
#
# Needs an empty database of its own (664 Baby URLs are also in the Kitchen crawl and pages.url is unique):
#   createdb -O metamenu metamenu_baby
# Every step is re-runnable. Order matters: pages before the taxonomy, the taxonomy before the labels,
# each raw-scrape resume file after its first pass, the seed before the rules.
set -euo pipefail
cd "$(dirname "$0")/.."

export TAXONOMY_DOMAIN=target.com TAXONOMY_ROOT="Baby Products"
B=data/baby
W=$B/workbooks
S=$B/raw_scrape

(cd data && shasum -a 256 -c --quiet CHECKSUMS.sha256) || { echo "data/ is incomplete or changed (see data/README.md)"; exit 1; }

uv run alembic upgrade head
uv run python -m app.loaders.semrush_pages "$W/output_target/fact_pages.csv"  target.com  "Target"   # pages + SEMrush stats
uv run python -m app.loaders.semrush_pages "$W/output_walmart/fact_pages.csv" walmart.com "Walmart"
uv run python -m app.loaders.subcategories "$W/output_target/dim_taxonomy.csv" target.com          # the 368-node taxonomy
uv run python -m app.loaders.mappings "$B/mapper/baby-20261203T071958Z.jsonl"   # labels, verdicts, facets, page types, node URLs
uv run python -m app.loaders.raw_scrape \
  "$S/results_target.jsonl" "$S/results_target_resume_20261203.jsonl" \
  "$S/results_walmart.jsonl" "$S/results_walmart_resume_20261203.jsonl"     # schema.org types per page
uv run python -m app.loaders.site_sheet data/sites/overview/target.com_2024-11_2026-11.csv target.com  # Overview: monthly site numbers (Ahrefs)
uv run python -m app.jobs.seed            # Target – Baby Products vs Walmart
uv run python -m app.jobs.run_rules 1     # proposal nodes, content gaps, structure moves, proposed subcategories

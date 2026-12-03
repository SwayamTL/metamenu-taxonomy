# data/

Every input file the backend loads, in one place. **Nothing here is in git** except this README and
`CHECKSUMS.sha256` (the files are large and some are client data). To set up a new machine or a server,
copy the whole `data/` folder next to the code, then check the copy is complete:

```bash
cd data && shasum -a 256 -c --quiet CHECKSUMS.sha256 && echo "data/ complete"
```

Loaders take file paths as arguments and read every value (dates, domains, labels) from inside the files,
never from a file's name or folder. Moving a file changes no number in the database.

After changing or adding a file, rebuild the checksums (from `data/`):

```bash
find . -type f ! -path ./README.md ! -path ./CHECKSUMS.sha256 ! -name .DS_Store -print0 | sort -z \
  | xargs -0 shasum -a 256 | sed 's#  \./#  #' > CHECKSUMS.sha256
```

## Layout

```
data/
├── baby/                       Target – Baby Products vs Walmart (current; database metamenu_baby)
│   ├── taxonomy/               the agreed Baby taxonomy, as delivered
│   ├── mapper/                 mapper output: one labelled row per URL (newest labels)
│   ├── workbooks/              the mapping pipeline's CSV/xlsx outputs (folder names as in Scraping/Matching)
│   │   ├── output_target/
│   │   ├── output_walmart/
│   │   └── output_compare/
│   └── raw_scrape/             the raw page scrape (Scraping/parser.py)
├── sites/                      whole-site monthly history, shared by both builds
│   ├── overview/               the team's site sheets (Ahrefs): one CSV per domain, feeds the Overview (Baby)
│   └── historical_rank_overview/  DataForSEO Labs history (Kitchen)
├── kitchen/                    Target – Kitchen Appliances vs Best Buy + Walmart (legacy; database metamenu)
│   ├── pages/                  crawled pages + DataForSEO traffic, and their JSON schemas
│   ├── ai_labels/              the AI categoriser's labels per page
│   ├── taxonomy/               the 141-node tree and the flat product-type list
│   ├── golden/                 500 hand-labelled pages (v2/ is the one loaded) + the scripts that built them
│   └── keywords/               keyword research: seeds, cached DataForSEO responses, exports
└── reference/                  the design canvas export (7 boards; same boards as design/design-reference/)
```

## Baby Products (current)

Built by the mapping pipeline in `Scraping/Matching/` (contract: its `SCHEMA.md`). Snapshot 2026-12-03.
Load order and exact commands: `scripts/load_baby.sh` (and the repo README).

| File | What it is | Loaded by | Fills |
|---|---|---|---|
| `baby/workbooks/output_target/fact_pages.csv` | Target's 13,182 URLs with scrape data and **SEMrush** metrics (traffic, keywords, top keyword, intents) | `semrush_pages … target.com "Target"` | `sites`, `pages`, `page_stats` |
| `baby/workbooks/output_walmart/fact_pages.csv` | Walmart's 17,688 URLs, same columns | `semrush_pages … walmart.com "Walmart"` | same |
| `baby/workbooks/output_target/dim_taxonomy.csv` | The taxonomy with node ids: root + 29 categories + 182 subcategories + 156 sub-subcategories = 368 nodes, 283 product types (`BP-0001`…) | `subcategories … target.com` | `subcategories` |
| `baby/mapper/baby-20261203T071958Z.jsonl` | Mapper verdict per URL (status, label at any depth, page type, facets, proposed term, evidence). Newer than the workbooks (~100 manual overrides) | `mappings` | `page_mappings`, `page_subcategories`, `page_facets`, `page_type_labels`, `pages.page_type`, `subcategories.url` |
| `baby/raw_scrape/results_target.jsonl`, `results_target_resume_20261203.jsonl`, `results_walmart.jsonl`, `results_walmart_resume_20261203.jsonl` | Raw scrape: which schema.org types each page's JSON-LD has. **Order matters:** each resume file after its first pass | `raw_scrape` (all four, in that order) | `pages.scrape_status`, `pages.jsonld_types` |
| `baby/workbooks/output_compare/compare_node.csv` | The pipeline's per-node comparison | not loaded | `tests/test_api.py` checks the API's rollups against it |
| `baby/taxonomy/Baby_Products_Taxonomy.xlsx`, other `workbooks/` CSVs and xlsx | The taxonomy as delivered; aggregates for the team's Google Sheet | not loaded | reference / checking numbers |

## Sites (both builds)

| File | What it is | Loaded by |
|---|---|---|
| `sites/historical_rank_overview/{target,walmart,bestbuy}.com_2024-11_2026-11.json` | 25 months of whole-site Google US numbers (DataForSEO Labs). Made by `scripts/site_history.py` (cached; needs DataForSEO credentials in `.env`) | `site_stats` → `site_stats` |
| `sites/overview/target.com_2024-11_2026-11.csv` | The team's **Target site sheet** (Ahrefs, delivered as "Target Website Data - Sheet1.csv"): 25 months of total traffic, Domain Rating, organic and paid keywords, backlinks, referring domains, ranking pages and category pages, plus an Average row (checked on load). No organic/paid split and no domain in the file. Loaded into `metamenu_baby` only, so it never sits next to DataForSEO numbers | `site_sheet <file> target.com` → `site_stats` |

## Kitchen Appliances (legacy)

Commands: `scripts/load_kitchen.sh`.

| File | Loaded by | Fills |
|---|---|---|
| `kitchen/pages/bestbuy_pages_all.jsonl`, `target_pages_all.jsonl`, `pages_all(Walmart).jsonl` | `pages <file> <domain> <name>` | `sites`, `pages`, `page_stats` (DataForSEO) |
| `kitchen/taxonomy/target_tree_kitchen_appliances.csv` (built by `scripts/build_tree.py` from `target_types_kitchen_appliances.csv`) | `subcategories … target.com` | `subcategories` |
| `kitchen/golden/v2/golden_v2_fixed.jsonl` | `golden_matches`, `page_types golden` | `page_subcategories` (golden), `page_type_labels` |
| `kitchen/ai_labels/pages_all(…)_categorized.jsonl` (3 files) | `ai_matches` | `page_subcategories` (ai) |
| `kitchen/keywords/out/export/keywords.csv` | `keywords` | `keywords`, `keyword_stats`, `keyword_subcategories`, `rankings` |

Everything else under `kitchen/` (golden drafts, keyword seeds, cached SERP responses, `pages*.schema.json`) is
the history of how those files were made. The scripts inside `kitchen/golden/` and the keyword pipeline
in the workspace's `scripts/` were written for an older folder layout and are not maintained.

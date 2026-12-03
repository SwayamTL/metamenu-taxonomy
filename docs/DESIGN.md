# Metamenu design: data and backend

Read this before touching the database, the data files or the backend. It explains **what data we have,
which table it lives in, how the tables connect, and how the backend turns it into the screens.**

- Backend code: this repo (FastAPI + SQLAlchemy + Alembic). `README.md` covers setup, `AGENTS.md` the conventions.
- Data files are **not in git** (big, and some are client data). They live in this repo's `data/` folder (git-ignored); `data/README.md` lists every file and `data/CHECKSUMS.sha256` proves a copy is complete. Ask the team for the folder.
- Original hand-built schema + scripts: `categorization/db/` (not in git). Kept as history with the **old names** (`categories`, `page_category_map`, `keyword_category_map`); this repo is the source of truth now.
- Frontend design: the Metamenu design canvas "Metamenu Taxonomy: Target Demo" (Overview, Competitors, Category, Subcategory,
  Action plan, Page audit, All categories). Copies of the boards are in `design/design-reference/`.

> **Direction change, 2026-12-03.** The project moved from *Target – Kitchen Appliances vs Best Buy + Walmart* to
> **Target – Baby Products vs Walmart** (Walmart is the only competitor). The Baby build is done: revisions `0005` (Baby data) and `0006` (proposals),
> the Baby loaders and rules, loaded into the database **`metamenu_baby`** (`.env`). The Kitchen build is kept in the
> database `metamenu` (also at `0006`). How we got here and what is left: [`BABY_PLAN.md`](BABY_PLAN.md).
> In this file ⏳ marks data we are waiting for, and "Kitchen" a part that only applies to the old build.

---

## 1. What the product does

Metamenu pitches a retailer (the **client**, **Target**) on its **category pages** in one division
(**Baby Products**) against a **competitor** (**Walmart**):

- **Category priorities** (All categories): for each of the 29 Baby categories, Target's organic traffic against
  Walmart's, the traffic gap and a priority (high: Walmart leads by 10K+ visits a month, medium 3K–10K, low, Target leads).
- **Status per node**: performing / ranking potential / not ranking / content gap, from page traffic.
- **Content gaps**: Walmart has a page for a product type, Target doesn't ("Create a category page for …").
- **Proposed subcategories**: product types or facet pages (diaper sizes, brands) Walmart has pages for that the
  taxonomy or Target lacks (from the mapper's `proposed_term`; facet pages like diaper sizes later).
- **Structure**: Target's page sits deeper in its breadcrumb than Walmart's winning page.
- **Keyword gaps**: searches where Walmart ranks and Target doesn't (⏳ no keyword data for Baby yet).
- **Action plan**: what the client decided to do, with status and owner.

## 2. The mental model: 3 layers, 3 kinds of data

**Layers** (each table belongs to exactly one):

| Layer | Meaning | Tables |
|---|---|---|
| **Per site** | Facts about a website, true no matter who the client is | `sites`, `site_stats`, `pages`, `page_stats`, `keywords`, `keyword_stats`, `rankings` |
| **Per taxonomy** | A client's product-type tree, and which pages/keywords belong to which node | `subcategories`, `page_subcategories`, `page_type_labels`, `keyword_subcategories` |
| **Per project** | One engagement: client + competitors + one branch of the tree, plus what we suggest and what they decide | `projects`, `project_competitors`, `runs`, `recommendations`, `plan_items` |

A new client means new rows, not new tables. Walmart's pages are loaded once and reused by every project that compares against Walmart.
Baby added `page_facets` (per site) and `page_mappings` (labels) plus some columns ([`BABY_PLAN.md`](BABY_PLAN.md) §5.1); the layers stay the same.

**Kinds of data:**

| Kind | Who writes it | Examples | Rule |
|---|---|---|---|
| **Raw** | loaders, from scraped/API files | pages, page_stats, keyword_stats, rankings | replaced on reload, never edited by hand |
| **AI / calculated** | AI models, rules jobs | `page_subcategories` (source='ai'), recommendations | tagged with `source`, re-generated, frozen per run |
| **User** | people, through the API | `plan_items`, human recommendations | never overwritten by a reload |

## 3. Data files → loaders → tables

All loaders live in `app/loaders/` and run as `python -m app.loaders.<name> <args>`.
Each one checks the **whole file first** and writes nothing if any row is bad. All are **re-runnable**.

**Baby Products** (current goal). Files in `data/baby/` (repo: `metamenu-taxanomy/data/`, listed in `data/README.md`), built by the mapping pipeline in
`Scraping/Matching/` (contract: `Scraping/Matching/SCHEMA.md`). Full profile of every file: [`BABY_PLAN.md`](BABY_PLAN.md) §2.

| File | What it is | Loader | Fills |
|---|---|---|---|
| `taxonomy/Baby_Products_Taxonomy.xlsx` (sheet Taxonomy) = `workbooks/output_*/dim_taxonomy.csv` (with node ids) | The **Baby Products taxonomy**: root + 29 categories + 182 subcategories + 156 sub-subcategories = **368 nodes**, **283 leaf product types** (`BP-0001`…`BP-0283`), node ids `BP.02.01` | `subcategories <file> target.com` (dim_taxonomy format) | `subcategories` (368 nodes, `code`, `product_type_id`) |
| `mapper/baby-20261203T071958Z.jsonl` | **Mapper output, newest labels**: one row per URL (Target 13,182, Walmart 17,688): status (mapped / excluded / review), scope, label at any depth, page type, facets, flags, proposed term, breadcrumb, h1, evidence, method (incl. 1,134 manual overrides). No traffic | `mappings <file>` | `page_mappings` (30,870), `page_subcategories` (26,918 primary + 12,452 span rows), `pages.page_type`, `page_facets` (34,461), `page_type_labels` ai (30,821), `subcategories.url` |
| `workbooks/output_target/fact_pages.csv`, `output_walmart/fact_pages.csv` | Same URLs, plus scrape data (meta title, products on page, filter, facets) and **SEMrush metrics** (traffic, keywords, top keyword, intents, LLM prompts), snapshot 2026-12-03 | `semrush_pages <file> <domain> <name>` | `sites`, `pages`, `page_stats` (Target 13,182 pages / 354,608 visits; Walmart 17,688 / 316,772) |
| `workbooks/output_*/agg_node.csv`, `output_compare/compare_node.csv`, other CSVs/xlsx | Pre-computed aggregates for the team's Google Sheet | not loaded | used to **check the API's numbers** |
| `raw_scrape/results_{target,walmart}.jsonl` + `*_resume_20261203.jsonl` | **The raw page scrape** (`Scraping/parser.py`): one row per URL with meta title/description, h1, canonical, breadcrumb, filters, child collections, product titles (Target: product ids), and **`jsonld_types`**: which schema.org types the page's JSON-LD has (not the JSON-LD itself). Target often served a shell without JSON-LD (`ok_no_jsonld`): only 734 of its 13,182 pages were read | `raw_scrape <files in order>` | `pages.scrape_status`, `pages.jsonld_types` (NULL = not read) |
| `sites/overview/target.com_2024-11_2026-11.csv` (repo: `data/sites/overview/`) | **The team's Target site sheet (Ahrefs)**: 25 months (Nov 2024–Nov 2026) of total traffic, Domain Rating, organic and paid keywords, backlinks, referring domains, ranking pages and category pages, plus an Average row the loader checks. No organic/paid split; the file names no domain. ⏳ Walmart's sheet | `site_sheet <file> target.com` | `site_stats` (25 Target rows) |
| Keywords for Baby | ⏳ none yet | `keywords <file>` | `keywords`, `keyword_stats`, `keyword_subcategories`, `rankings` |
| `seeds/seed_projects.sql` (repo) | **Target – Baby Products** vs `walmart.com` (the Kitchen seed is in `seeds/legacy/`) | `python -m app.jobs.seed` | `projects`, `project_competitors` |

Order: `semrush_pages` (both sites) → `subcategories` → `mappings` → `raw_scrape` → `site_sheet` → `seed` → `run_rules`. Exact commands: `README.md` and `scripts/load_baby.sh`.
Then `python -m app.jobs.run_rules <project_id>` writes `runs` + `recommendations` (Baby: 38 content gaps, 53 structure moves, 15 proposed subcategories).

**Kitchen (legacy, in `data/kitchen/`; commands in `scripts/load_kitchen.sh`):** `pages/target_pages_all.jsonl` / `bestbuy_pages_all.jsonl` / `pages_all(Walmart).jsonl`
(`pages` loader, DataForSEO traffic), `taxonomy/target_tree_kitchen_appliances.csv` (141-node hybrid tree, `scripts/build_tree.py`),
`golden/v2/golden_v2_fixed.jsonl` (500 hand labels, `golden_matches`, `page_types golden`), `ai_labels/pages_all(…)_categorized.jsonl`
(`ai_matches`), `keywords/out/export/keywords.csv` (`keywords`). `app.jobs.check_tree` checks the Kitchen tree against
`target_types_kitchen_appliances.csv`. Mapper accuracy vs golden was Best Buy 93.0%, Target 87.8%; there are no golden labels for Baby.

## 4. How the tables connect

```mermaid
erDiagram
  sites ||--o{ pages : "has"
  sites ||--o{ site_stats : "monthly history"
  sites ||--o{ subcategories : "owns taxonomy"
  sites ||--o{ rankings : "ranks"
  pages ||--o{ page_stats : "dated snapshots"
  pages ||--o{ page_subcategories : "labelled as"
  pages ||--o{ page_type_labels : "brand/hub/promo"
  pages ||--o{ page_facets : "brand, size, age..."
  pages ||--o| page_mappings : "mapper verdict"
  subcategories ||--o{ subcategories : "parent_id (tree)"
  subcategories ||--o{ page_subcategories : ""
  subcategories ||--o{ keyword_subcategories : ""
  keywords ||--o{ keyword_subcategories : ""
  keywords ||--o{ keyword_stats : "dated snapshots"
  keyword_stats ||--o{ rankings : "(keyword_id, as_of)"
  sites ||--o{ projects : "client_site_id"
  subcategories ||--o{ projects : "root_subcategory_id"
  projects ||--o{ project_competitors : ""
  sites ||--o{ project_competitors : "competitor_site_id"
  projects ||--o{ runs : ""
  runs ||--o{ recommendations : "snapshot"
  projects ||--o{ recommendations : ""
  subcategories ||--o{ recommendations : ""
  pages |o--o{ recommendations : "page_id (optional)"
  projects ||--o{ plan_items : ""
  subcategories ||--o{ plan_items : ""
  recommendations |o--o{ plan_items : "recommendation_id (optional)"
  pages |o--o{ plan_items : "page_id (optional)"
```

In words:
- **Site → pages → page_stats**: a site has pages. Each page has dated traffic snapshots.
- **Site → site_stats**: the whole site's numbers, one row per month (Overview chart and KPIs).
- **Subcategory tree**: `subcategories.parent_id` points to the parent. The root has `parent_id NULL`. The tree belongs to the client's site.
- **Page ↔ subcategory** is many-to-many through `page_subcategories`, one row per page, subcategory and labeller (golden / ai / human).
- **Keyword ↔ subcategory** is many-to-many through `keyword_subcategories` ("pour over coffee maker" is in two subcategories).
- **Keyword → keyword_stats → rankings**: a ranking exists only for a keyword+date that was checked (composite FK). It belongs to a **site, not a page**.
- **Project** = client site + root subcategory + competitors. "Which subcategories are in the project" = everything under the root, at any depth (recursive CTE).
- **Run → recommendations**: each generator run writes a frozen snapshot. **Plan item → recommendation** (optional) records where an action came from.

## 5. Table reference

`id` = `BIGINT GENERATED ALWAYS AS IDENTITY` surrogate key. **NK** = natural key, enforced UNIQUE.

**Naming:** lowercase `snake_case`, plural table names (the Postgres convention: unquoted names are folded to lowercase,
so CamelCase would need "quotes" in every query). Join tables are named after what they hold, never `_map`:
`page_subcategories`, `keyword_subcategories`. The product-type tree is called **subcategories** everywhere
(table, `subcategory_id` columns, API, code). Only the input files still say "category" (the keyword CSV's
`category` column, the AI file's `"category"` key, `target_category` in the taxonomy CSV), and "category page"
means a kind of web page, as does `rankings.page_type = 'category'`.

### Per site

**`sites`**: a website. NK `domain_name` ('target.com'). Columns: `name`.

**`pages`**: one crawled URL. NK `url`. FK `site_id`. Columns: `final_url`, `fetch_status` (ok/failed), `http_status`, `meta_title/description/keywords`,
`h1[]`, `h2[]`, `canonical_url`, `is_self_canonical`, `robots_meta`, `is_noindex`, `breadcrumb[]`, `depth` (**generated** = number of breadcrumb items).
Lists are `text[]` because they're display-only and never joined on.
Baby files have no meta description, h2, canonical or robots (they stay NULL/empty); `h1` is one string and the breadcrumb a `" > "` string, split on load.
Baby adds `collection_key` (the mapper's `unit_id`: one retailer collection and its filter variants), `page_type` (category_page, category_hub,
deals, curated_shop, brand_shop, …), `is_filtered`, `filter_type`, `filter_value`, `products_on_page`, `total_results`, `has_jsonld` (superseded: it says "no" for Target pages whose JSON-LD wasn't read).
From the raw scrape (`raw_scrape`, revision `0007`): `scrape_status` and `jsonld_types` (`text[]` of schema.org types; NULL = the page's JSON-LD wasn't read, `{}` = read, none).
**`page_facets`**: PK `(page_id, facet_type, value)`, plus `source` (filter / heading / …): brand, size, age_stage, color… from the mapper.

**`page_stats`**: dated performance snapshot per page. UNIQUE `(page_id, as_of)`. Columns: `est_monthly_traffic`, `ranking_keywords_count`,
`ranks_in_google`, `pos_1`, `pos_2_3`, `pos_4_10`, `pos_11_100`, `source`. Read the latest row with `LEFT JOIN LATERAL ... ORDER BY as_of DESC LIMIT 1`.
Kitchen rows are DataForSEO; Baby rows are **SEMrush** (one snapshot, 2026-12-03): `traffic` → `est_monthly_traffic`, `keywords` → `ranking_keywords_count`.
SEMrush has no position buckets (`pos_*` are NULL, which is not "no rankings") and adds `top_keyword`, `traffic_change`, `traffic_pct_of_site`, intent split, `llm_prompts`, `answer_engines` (columns; `intents` is JSONB traffic by intent).

**`keywords`**: one search term. NK `keyword` (CHECK: lower-case, trimmed). Columns: `brand` (NULL = generic).

**`keyword_stats`**: PK `(keyword_id, as_of)`. Columns: `search_volume` (monthly avg, Google US; **NULL = no data**; the export writes 0 for that, and the loader converts it),
`serp_features[]` (ai_overview, popular_products…). A row also means "we ran the SERP check that day".

**`rankings`**: a site's **best** organic position for a keyword on a date. PK `(keyword_id, site_id, as_of)`. FK `(keyword_id, as_of)` → `keyword_stats`.
Columns: `position` (1–100, organic rank), `page_type` (category/landing/search/product/content), `display_url` (matched crawl URL, or Google's breadcrumb text,
because **Google hides the real link**), `title`, `results_in_top50`. **No row = not in the top 50.** There is no `page_id` on purpose: no screen needs the page, and the URL can't be recovered reliably.

**`site_stats`**: one month of a whole site's performance. PK `(site_id, month)`, `month` = first day of the month (CHECK). **One source per row**: each loader
replaces whole rows (the other source's columns go back to NULL), so a row never mixes two tools. **NULL = the source doesn't give that number**, never 0.
Always: `source`, `total_traffic` (organic + paid when split), `organic_keywords`, `paid_keywords`. Two sources (revision `0008`):
- **The team's site sheet** (Ahrefs, `app.loaders.site_sheet <csv> <domain>`; the Baby build): also `domain_rating` (0–100, CHECK), `backlinks`, `referring_domains`,
  `ranking_pages` (pages earning organic traffic), `category_pages` (site-wide, the sheet's count). No organic/paid split or position buckets.
- **DataForSEO Labs `historical_rank_overview`** (`app.loaders.site_stats <json files>`; the Kitchen build): also `organic_traffic`, `paid_traffic`, their costs
  and `organic_pos_1` … `organic_pos_11_100`. Fetch with `python3 scripts/site_history.py [domains] --months 24` (about $0.15 per site, cached), then load.
The two disagree (Nov 2026 Target: 55.7M organic visits and 8.0M keywords in DataForSEO, 58.5M total and 14.6M in the sheet), so each build loads one of them.
Not in it: traffic by page type.

### Per taxonomy

**`subcategories`**: tree node. FK `site_id` (whose taxonomy), `parent_id` (self). UNIQUE NULLS NOT DISTINCT `(site_id, parent_id, name)`, so two roots can't share a name either.
`name` is kept exactly as in the source file. No `created_at` games: the taxonomy is loaded, not edited.
**Baby tree:** root "Baby Products" › 29 categories › 182 subcategories › 156 sub-subcategories (368 nodes, 4 levels). A leaf is a
**product type** with an id `BP-0001`…`BP-0283`; a subcategory with no third level is itself the leaf. It is a neutral taxonomy shared by
both retailers (the design's sidebar calls it the "PIM export"), attached to the client's site like every tree. Columns `code` (the
pipeline's `node_id`, e.g. `BP.02.01`, UNIQUE per site) and `product_type_id` (leaves only); the loader matches on `code`, then name. Names are unique across all
levels today. Labels sit at **any** depth (a page that spans several types is labelled with their parent), so internal nodes have pages of their own.
**Names are unique per site** (the label and keyword loaders look nodes up by name). The loader matches by name and **moves** existing rows (keeps their ids), so labels, keyword links and recommendations survive a re-shape. It never deletes a node.
`display_name` = what the client's site calls the node (NULL = same as `name`): the frontend shows it, loaders keep using `name`.
`source` = where the node came from: `client_site` (the agreed taxonomy / the client's own types) or `ai` / `human` (a node **we propose**; CHECK). All 368 Baby nodes will be `client_site`; proposed terms become `ai` nodes.
`url` = the client's own page for the node; NULL = none. The Baby taxonomy has no URLs: the `mappings` loader sets it to Target's
**unfiltered** page labelled with the node, the one the mapper matched by name first (`code:exact`: Target's "Baby Bath" page, not its busier "Bath Tubs & Seats"), then the highest traffic (multi-category pages last, so the root gets Target's Baby hub). 179 of 368 nodes have one; a node whose
Target pages are all filter variants gets none. With those URLs: 289 same, 79 moved (Target files the page under another parent than the taxonomy), 0 added.
The API derives `placement` per node: `added` (source ai/human) / `moved` (the client's page sits under another parent) / `same`. The sidebar marks added (dashed ring) and moved (solid ring) nodes, and its **Show content gaps** switch, when off, hides gap nodes (status `gap`) and `added` nodes; a hidden node's children that are not gaps move up to its parent.
*Kitchen:* the 141-node **hybrid** tree (Target's menu as the frame, 124 product types placed in it by `scripts/build_tree.py`; 140 same, 1 moved).

**`page_subcategories`**: "page X is about subcategory Y, says Z". UNIQUE `(page_id, subcategory_id, source)`. `source` ∈ golden / ai / human.
`grade` 1–3 (required for golden), `confidence` 0–1 (required for ai), `is_primary` (at most one primary per page and source: partial unique index).
Confidence is kept raw. Bucketing it into grades was rejected because the cut-offs would be arbitrary.
**Baby:** one primary row per `status = mapped` URL, at its deepest named level (`multi_category` / `division_hub` pages at the root). Confidence
comes from the mapper's evidence ("jev node: … (0.96)"); 4,045 mapped rows have none, so revision `0005` dropped the "ai needs confidence" CHECK. Manual overrides stay `ai` (the mapper's final answer).
Multi-category pages' spans (`spans_categories`) are `is_primary = false` rows: the API counts primary rows only, so a span never inflates a rollup.
Excluded (`out_of_scope`, `mixed_divisions`) and `review` URLs get no row. **`page_mappings`** (PK `page_id`) keeps every URL's mapper result (status, scope,
method, reason, flags, candidates, proposed term, taxonomy/rules version) so excluded and review pages and the reasoning aren't lost.

**`page_type_labels`**: PK `(page_id, source)`. `is_brand`, `is_hub`, `confidence` (ai). The structure rule only compares pages that are neither brand nor hub.
*Kitchen:* golden has 500 pages; AI labels were never loaded, so structure suggestions are off.
**Baby:** derivable from the mapper's `page_type` and facets (brand_shop or a brand filter → brand; category_hub / division_hub → hub;
deals, seasonal, gifts, new_trending, character and curated shops, business, not a collection → `is_promo`). The `mappings` loader writes them
(confidence = the mapper's page-type confidence), which switched structure suggestions on.

**`keyword_subcategories`**: PK `(keyword_id, subcategory_id)`. AI-mapped, human-reviewed. No `source`/`is_primary` (MVP decision: the export's `role`/`is_primary` columns are ignored).

### Per project

**`projects`**: NK `name`. FKs `client_site_id`, `root_subcategory_id`. Trigger: the root subcategory must belong to the client's site.

**`project_competitors`**: PK `(project_id, competitor_site_id)`. Trigger: the client can't be its own competitor.

**`runs`**: one execution of a generator (`generator` = 'rules-v2', later the AI system). `finished_at NULL` = running or crashed, and the view ignores it.

**`recommendations`**: a suggestion. `rec_type` ∈ content_gap / structure / page_fix / proposed_subcategory. `source` ∈ rule / ai / human.
`status` ∈ suggested (machine) / pending_review / approved / rejected (human only, CHECK). Human rows have no `run_id` (CHECK).
`score` is frozen per run. `details` JSONB holds display-only extras (competitor breakdown, breadcrumbs). Identity per run:
UNIQUE NULLS NOT DISTINCT `(run_id, rec_type, subcategory_id, page_id, proposed_name)`. Trigger: subcategory/page must be the client's, and the run must be this project's.

**`plan_items`**: what the client decided. `action_type` ∈ new_page / structure / page_fix. `status` todo / in_progress / done. `owner`, `recommendation` (text),
`evidence`, `source` (ai = copied from a suggestion, human = typed). Optional `recommendation_id`, `page_id`. UNIQUE NULLS NOT DISTINCT
`(project_id, action_type, subcategory_id, proposed_name)`, so nothing is in the plan twice. Trigger: subcategory/page must be the client's, and it keeps `updated_at` current.
The opportunity (traffic, volume) is **not stored**: it's calculated live, so it never goes stale.

### Views (saved queries, never stale)

**`project_pages`**: one row per (project, page, subcategory label) with role (client/competitor), site, breadcrumb, depth, label source/grade/confidence/primary,
and the page's latest traffic. Most screens and the rules read this instead of repeating 7 joins.

**`current_recommendations`**: what the screens show: the newest **finished** run's suggestions, plus human ones (pending/approved), minus machine rows replaced by an approved human row.
Adds `action_type` (derived from `rec_type`) and `in_plan` (**derived**: does a matching plan item exist?). "In plan" is never stored.

### Proposed subcategories (`app/proposals.py`)

A **proposal** is a node we add to the client's tree for a product type the taxonomy lacks: `subcategories.source = 'ai'`, no `code` or
`product_type_id`, `placement = added` (dashed ring in the sidebar, "Proposed · Not on Target's site" in the Category table, hidden with
**Show content gaps** off, like the design's "Size 6 diapers" gap nodes).
- **Made by the rules job:** for each mapper `proposed_term` whose competitor pages earn ≥ `MIN_TRAFFIC` (10) visits a month and that the
  client has no page for, under the node most of those pages are labelled with. A name already in the client's taxonomy (open, accepted
  or dismissed) is never added again. Then `place_pages` moves those pages' primary AI labels from the parent onto the proposal: every
  rollup stays the same, and the proposal gets the competitor's pages, traffic and `gap` status. The `mappings` loader runs the same
  placement after every reload, so a reload lands in the same state.
- **Suggested:** one `proposed_subcategory` recommendation per open proposal the client has no page for, on the proposal node itself
  (`proposed_name` NULL, action `new_page`). Content gaps skip proposals, so nothing is suggested twice.
- **Accepted = in the action plan** (derived, never stored): a `new_page` plan item on the proposal, from `POST …/proposals/{id}/accept`
  or "Add to plan" on its recommendation (the same item; the second gets 409). Removing the plan item un-accepts it.
- **Dismissed:** `subcategories.dismissed_at` set. The node leaves the project tree everywhere (`PROJECT_TREE_CTE`, child counts,
  detail 404), its pages go back to the parent (`unplace_pages`), later rules runs don't re-propose it. **Restore** clears it and re-places the pages.
- **Rules in the database (revision 0006):** only proposals can be dismissed (CHECK `subcategories_only_proposals_dismissed`); a node in the
  plan can't be dismissed (trigger `check_subcategory_dismissal`); a dismissed node can't get a plan item (`check_plan_item`). The API returns 422.

## 6. Rules the database enforces (so the API doesn't have to)

CHECK constraints (allowed values, golden needs grade, ai needs confidence, human rows have no run…), UNIQUE constraints (natural keys, no duplicate plan items),
partial unique index (one primary label per page and source), composite FK (ranking ⇒ checked keyword+date), and 5 plpgsql triggers:
`check_project_consistency`, `check_competitor_not_client`, `check_recommendation`, `check_plan_item` (also: no plan item on a dismissed
proposal), `check_subcategory_dismissal` (no dismissing a node that is in the plan).
The API lets the database refuse and maps the error: duplicate → **409**, broken rule → **422**.

## 7. How the backend works

```
 files (crawl, DataForSEO, AI mapper, golden)          people (frontend)
        │                                                     │
   ① loaders  ──►  raw + label tables                         │
        │                                                     │
   ② seed     ──►  projects, project_competitors              │
        │                                                     │
   ③ generators (jobs) ──► runs + recommendations (frozen)    │
        │   rules-v2 (content gaps, structure, proposed subcategories) · AI system later
        ▼                                                     ▼
   ④ FastAPI (read)  ◄── views + SQL ──►  JSON per screen   ⑤ FastAPI (write): plan_items
```

1. **Ingest**: a loader per file type. Raw data is replaced for what the file covers. Nothing else is touched.
2. **Configure**: a project = client + competitors + root subcategory (seed today, an admin endpoint later).
3. **Generate**: a job opens a `run`, inserts recommendations, then sets `finished_at`, all in one transaction. Each run is a new snapshot. Old runs stay for comparison.
   The future **AI system** is just another generator: same tables, `source='ai'`, its own `generator` name. It's also where subcategory verdicts will come from.
   (The LLM verdicts in the keyword export are preliminary and deliberately **not** loaded.)
4. **Serve**: every endpoint is project-scoped (`/projects/{id}/...`). It loads the project (404 if missing), limits itself to the project's subcategory tree and sites, and reads "latest" data by date.
5. **Act**: the only user writes are plan items ("Add to plan" copies a recommendation; status/owner edits; remove). `in_plan` updates automatically through the view.

**Screens → endpoints**

| Screen | Endpoint(s) | Built from |
|---|---|---|
| Project switcher | `GET /projects` | projects, sites, subcategories |
| All categories (`/categories`) | `GET /projects/{id}/subcategories` (+ recommendations, plan-items) | The root's direct children (the 29 Baby categories), each rolled up: KPI tiles, priority buckets (`domain/categories.ts`: high ≥ 10K gap, medium ≥ 3K), the "Where to focus" quadrant and the table. "+ Add" writes a plan item |
| Category (`/categories/{id}`) and the sidebar tree | `GET /projects/{id}/subcategories` | tree CTE + project_pages (coverage) + keywords/rankings (gap summary). Flat list with `parent_id`, `level`, `child_count`: the sidebar builds the tree. Every number is **rolled up** over the node's subtree (each page/keyword once), **status included**: every node, product types too, is judged on the summed traffic of all its pages and everything under it, the figures the screens print beside the pill (and the rule `compare_node.csv` uses for `traffic_leader`). Until 2026-12-03 a product type was judged on its main page alone, which made 28 Baby rows contradict their own numbers. **Status is decided by traffic** (`ranking_status`): the client's traffic against the best competitor's; `gap` = no client page for the node or anything under it, the content-gap rule's scope. Only the page-level table (`page-rows`) judges a row on the pages that row shows (see Subcategory). Coverage gives `pages` (URLs, filter variants included), `collections` (a collection and its filter variants once) and `ranking_pages` (URLs earning organic traffic: the Category screen's "Ranking pages" and "Traffic per page" bars, and the count under each site's traffic in its Subcategories table). The 29 categories open the Category screen (sidebar, All categories, Action plan: `nodeHref` in `app/paths.ts`); subcategories and below open the Subcategory screen. The Category table's first row, "<Category> as a whole", holds the pages filed on the category itself (hubs, their filters, pages spanning several types: 41% of Target's Baby traffic): the category's total minus its children's, so the rows always add up to the card. All categories' rows also show ranking pages, and "N product types" counts nodes with a `product_type_id` (proposals listed apart). `performing` = the client earns at least as much (ties go to the client), `potential` = a competitor earns more, `not-ranking` = the client has a page earning under `MIN_TRAFFIC` (10) visits a month, `gap` = no client page while a competitor has one or ranks for the node's keywords. The frontend's copy of the threshold is `MIN_TRAFFIC` in `domain/compare.ts`; `tests/test_api.py` checks the two match |
| Subcategory | `GET /projects/{id}/subcategories/{subcategory_id}`, `GET /projects/{id}/subcategories/{subcategory_id}/page-rows` | project_pages, keywords, rankings. The five tiles are the node's **totals** from the tree (all pages, everything under it), the same figures as its Category row and its status pill; the page match review below feeds the structure card, not the tiles. The detail includes the node's subtree; each page says which node it is labelled with. `page-rows` is the page-level table, **one row per topic** (`app/topics.py`), as on the board: for each node in the subtree with pages or keywords of its own, a row for the node itself (its collection page) and one per topic inside it that some site earns `MIN_TRAFFIC` visits a month with: a facet value (brand "Pampers", size "Size 5", age "Newborn") or the words a page's heading adds to the node's name (Target's type filter "Disposable Overnight Diapers" and Walmart's "Overnight Diapers" page are both "overnight"). Topic keys ignore the facet type and normalise the wording (Target's "Size 5 (Over 27 Lbs)" = Walmart's "Size 5"; "The Honest Company" = "Honest"); the node's and its parents' words never make a topic (Walmart's "Car Booster Seats" is its Booster Seats page). A product line ("Pampers Swaddlers") stays a row of its own; pages with two or more facets, rating and price filters, and topics nobody earns traffic with go in the node's own row. Each site's cell is its best page for the row (unfiltered first, then the most traffic; for the node's own row, a page about the node itself first), with `is_filtered` (a "Filter" tag in that site's cell: Target often has a filter where Walmart has a page of its own), how many of the site's pages are in the row and their traffic together ("+65 pages · 1.2K in all"). **Every page is in exactly one row**, so the rows' pages add up to the tiles (`tests/test_api.py` checks it). A row's status is judged on its cells, so its tab always agrees with them. Its keyword: the node's top generic keyword (own row), else the best pages' SEMrush `top_keyword`, preferring one that doesn't name a site; no volume. "+ Add" on a topic row makes a plan item of its own (`proposed_name` = the row's title, `page_id` = the client's page). Kitchen pages have no mapper data (`collection_key`), so Kitchen keeps one row per node. Topics the two sites file at different depths can't meet in one row: `python -m app.jobs.check_label_depth` lists them (Walmart's Pampers, Huggies and Size 1-7 diaper pages are filed under Diapers & Training Pants, Target's under Disposable Diapers). Detail pages carry `is_filtered`. The "Page audit and schema" tab: its Schema markup card and the Structured data and FAQ section rows are real (`GET /projects/{id}/subcategories/{subcategory_id}/schema`, `app/routers/schema_markup.py`): for CollectionPage, ItemList, FAQPage and BreadcrumbList, present / missing / not checked / no page on the client's node page (`subcategories.url`) and each competitor's (the same choice: unfiltered, labelled with the node, matched by name first, then traffic). A page whose JSON-LD wasn't read is judged on the site's fully loaded pages of the same kind (filtered or not) when 90% of at least 10 agree, and says so (`basis = site`, a tooltip on screen): Target's 28 fully loaded unfiltered pages all have BreadcrumbList and none of the other three. The tab's other content elements are sample data, tagged Sample. (`GET /projects/{id}/keywords` still exists; the screen no longer uses it) |
| Competitors | `GET /projects/{id}/competitors` | project_pages + rankings, plus each site's latest `site_stats` month: `total_traffic` (the "Site traffic" card, the Overview's Total traffic), `organic_traffic` (DataForSEO only) and `ranking_pages` (site sheet only). A site without `site_stats` shows "–" (Walmart, ⏳ its sheet). "Collection page performance" is sample data on the screen (no per-page-type history exists) |
| Action plan | `GET /projects/{id}/recommendations`, `GET/POST /projects/{id}/plan-items`, `PATCH/DELETE /plan-items/{id}` | current_recommendations, plan_items; the opportunity column is live from the tree (traffic gap, top competitor's ranking keywords). Accepted proposals are "New page" rows. **Ways in, as on the boards:** "+ Add" on every All categories row, every Category row and every page-level row, and "Add to action plan" in every Subcategory header (`components/NodePlanButton.tsx`): a node's recommendation when it has one (content gap, proposal), otherwise an item of its own, a page fix "Close the traffic gap on X" when the client has a page or a new page when it hasn't, with evidence like "Walmart leads by 3,330 visits a month" (`planEvidence`) |
| Proposals (Category screen's "Proposed subcategories" card of `ProposalCard`s; a proposal's own Subcategory page) | `GET /projects/{id}/proposals?include_dismissed=`, `POST /projects/{id}/proposals/{node_id}/accept`, `…/dismiss`, `…/restore` | added nodes + current_recommendations + plan_items + their pages. Each: state (proposed / accepted / dismissed), parent, evidence, per-site pages, traffic, main URL and top keyword. The card: Add to plan ⇄ In plan, Dismiss (toast with Undo), and a "Dismissed" footer with Restore |
| Overview | `GET /projects/{id}/overview?site_id=&months=24` | `site_stats`. Same tiles/order as the design board; raw numbers. A % change (year over year) only on the tiles the board shows one on: Total traffic, Organic and Paid keywords. Each KPI's `history` (one value per month of `traffic.months`) feeds the chart when its tile is picked; `null` when a chart month lacks the number. Baby (site sheet): all 8 tiles with 24 months; "Authority score" is Ahrefs Domain Rating, and its chart change is in points (`change_unit`). Total traffic charts one line when the source has no organic/paid split (`traffic.organic`/`paid` and `traffic_split` null), organic + paid with toggles when it has (DataForSEO). Category pages: the source's site-wide count, else (DataForSEO) the site's pages mapped to the project's tree, without history. Callouts, year over year: referring domains down 5%+, organic keywords down 10%+, keywords and traffic moving apart; "View referring domains" opens that tile's chart |
| Page audit | not yet | needs page audit data; the screen shows labelled sample data. Schema presence per node is on the Subcategory audit tab (above); generating the markup itself is planned in `docs/SCHEMA_MARKUP_PLAN.md` |

## 8. Changing the schema

Never edit the baseline SQL (`migrations/sql/`, `0001_baseline.py`). To change something:
edit `app/models.py` → `alembic revision --autogenerate -m "..."` → **read and fix the file** (autogenerate can't see CHECKs, triggers, views) →
`alembic upgrade head` → `alembic check` must say "No new upgrade operations detected".
A database built from the old `db/*.sql` files has the old names (`categories`, `page_category_map`…): drop it and rebuild with Alembic + the loaders.

## 9. Status (2026-12-03)

**Baby build, database `metamenu_baby` (the `.env` default), revision `0008`:** 18 tables + 2 views. Target and Walmart pages with
SEMrush stats (30,870), the Baby taxonomy (368 nodes, 283 product types), mapper verdicts and labels, facets, AI page types,
project 1 "Target – Baby Products" vs Walmart, rules-v2 run (38 content gaps, 51 structure moves, 15 proposed subcategories).
Checked against the pipeline's `compare_node.csv`: Target's pages and traffic match on every node but the one a later manual
override touches; Walmart differs on ~20 nodes for the same reason; the 38 `gap` nodes are exactly the workbook's `gap_target`.
The 15 proposals are open (none accepted or dismissed); 110 Walmart/Target pages are filed under them.
Target's site sheet: 25 months in `site_stats` (Walmart has none yet).
`pytest`: 52 passed, 4 skipped (keyword tests: no such data yet).

**Kitchen build, database `metamenu`** (revision `0008`, same code): Target's 141-node tree, Target/Best Buy/Walmart pages, golden + AI labels,
keywords, `site_stats` for 3 sites, project 1 "Target – Kitchen Appliances". `pytest` against it: 40 passed, 16 skipped (Baby-only tests).

**Frontend:** on the Baby boards, reading the API above. All categories, Category, Subcategory and the Action plan show Baby data;
proposals can be accepted into the plan, dismissed and restored.
Sample data, labelled on screen: Competitors' collection page performance, the Subcategory audit tab's content elements other than Structured data and FAQ section (tagged Sample), Page audit.
Overview shows Target's site sheet (all 8 tiles, chart, callouts); the Competitors "Site traffic" table shows Target's traffic and ranking pages, Walmart "–".

**Still to do:**

| Item | Unblocks | Notes |
|---|---|---|
| ⏳ Walmart's site sheet | Overview with `?site_id=` Walmart, Walmart's row in Competitors' Site traffic | `site_sheet <file> walmart.com`. Not the DataForSEO history: it would compare two tools |
| Rebuilt mapping workbooks from the final JSONL | exact match with `compare_node.csv` for Walmart | data team (`Scraping/Matching/build_mapping_sheet.py`) |
| Facet pages (diaper sizes, brands, ages) | the design's "Size 6 diapers" style gap nodes | done as page-level topic rows (2026-12-03); as tree nodes or recommendations still open |
| Same topic filed at different depths | page-level rows that line up across sites | `app.jobs.check_label_depth` lists them (53 today, Walmart's diaper sizes first). We keep the mapper's labels as they are, so the API matches `compare_node.csv`; a fix belongs in the mapping pipeline |
| ⏳ Keyword/SERP data for Baby | keyword gaps, keyword status, keyword volumes | `keywords` loader |
| ⏳ Page audit crawl | Audit screen, page_fix suggestions | goes into `recommendations` (rec_type='page_fix') |

## 10. Data quirks to remember

**Baby**
- **The mapping JSONL is newer than the workbook CSVs:** ~100 URLs differ (mostly `override:manual`). We load labels from the JSONL and SEMrush metrics from `fact_pages.csv`; a rebuilt workbook would make the two agree.
- **Most URLs are filter variants.** 11,320 of Target's 11,612 mapped URLs are filtered (brand, color, size…), 10,223 earn under 10 visits a month; Walmart 13,276 of 15,305. A collection (`unit_id`) and its filter URLs are one page to a person. Pick the unfiltered page as a site's main page (Walmart's top URL for Car Seats is "All Graco Car Seats").
- **Multi-category pages count only at the root**; their per-category exposure (spans) is never added to rollup traffic (`Scraping/Matching/SCHEMA.md`).
- **Breadcrumbs start at the department on both sites** ("Baby > …"; much Target baby clothing sits under "Clothing, Shoes & Accessories"), never at the site name, so depth is comparable. 321 Walmart and 48 Target URLs have none.
- **The SEMrush exports were pulled by the word "baby"**, so they include other divisions (BaBylissPRO, Babybel, kitchen utensils by Innobaby): those are `excluded`.
- **SEMrush traffic is a model, one snapshot (2026-12-03), no history per page**, and has no keyword positions.
- **The xlsx "Retailer demand" sheet uses URL-path matching**, not the mapping (Diapers & Training Pants, Target: 24,316 there vs 11,371 mapped). Check the API against `compare_node.csv`, not that sheet.
- **664 Baby URLs (291 Target, 373 Walmart) are also in the Kitchen crawl**; `pages.url` is unique across sites, which is why Baby lives in its own database.
- Flags worth surfacing: 56 Spanish pages, 49 fetch failures, 2 safe-sleep compliance pages, 32 cross-listed with Kitchen (`crosslist_KA-0159`, baby food makers).

**General**
- **The site sheet** (Baby): Domain Rating sits at 91 every month, so its chart is flat ("0 pts since Dec 2024"). Backlinks fall from 66M to 26M (Nov 2025) and climb back to 46M: a tool's recount, not necessarily real. Paid keywords are in the low thousands.
- **`site_stats` caveats (DataForSEO history):** Nov 2024 (the first month) is far below Dec 2024 for every site; treat it as incomplete. Paid numbers are patchy (Target goes from ~20K paid keywords to under 100 in Feb 2025), so show paid with a warning or not at all.
- **Postgres transactions don't nest.** A `COMMIT` inside a script run inside another transaction commits the outer one. The baseline strips the SQL files' own BEGIN/COMMIT for this reason.
- *Kitchen only:* Walmart's Kitchen breadcrumbs didn't start with the site name (depth not comparable); hub pages got no AI label; Target mostly ranked with `landing` pages; the keyword export in Numbers format is not a CSV (use `keywords/out/export/keywords.csv`).

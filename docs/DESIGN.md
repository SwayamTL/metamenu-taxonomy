# Metamenu design: data and backend

Read this before touching the database, the data files or the backend. It explains **what data we have,
which table it lives in, how the tables connect, and how the backend turns it into the screens.**

- Backend code: this repo (FastAPI + SQLAlchemy + Alembic). `README.md` covers setup, `AGENTS.md` the conventions.
- Data files are **not in git** (big, and some are client data). They live in the `categorization/` folder, one level above this repo; ask the team for them.
- Original hand-built schema + scripts: `categorization/db/` (not in git). Kept as history with the **old names** (`categories`, `page_category_map`, `keyword_category_map`); this repo is the source of truth now.
- Frontend design: the Metamenu design canvas (Overview, Categories, Subcategory, Competitors, Action plan, Audit).

---

## 1. What the product does

Metamenu pitches a retailer (the **client**, today **Target**, "Kitchen Appliances") on its **category pages**
against **competitors** (**Best Buy**, **Walmart**):

- **Content gaps**: a competitor has a category page, the client doesn't ("Create a category page for Refrigerators").
- **Keyword gaps**: searches where a competitor is in Google's top 50 and the client isn't ("air fryer", 673K/month).
- **Structure**: the client's page sits deeper in its menu than the competitor's winning page.
- **Proposed subcategories**: popular sub-types nobody has a page for (later, from the AI system).
- **Action plan**: what the client decided to do, with status and owner.

## 2. The mental model: 3 layers, 3 kinds of data

**Layers** (each table belongs to exactly one):

| Layer | Meaning | Tables |
|---|---|---|
| **Per site** | Facts about a website, true no matter who the client is | `sites`, `site_stats`, `pages`, `page_stats`, `keywords`, `keyword_stats`, `rankings` |
| **Per taxonomy** | A client's product-type tree, and which pages/keywords belong to which node | `subcategories`, `page_subcategories`, `page_type_labels`, `keyword_subcategories` |
| **Per project** | One engagement: client + competitors + one branch of the tree, plus what we suggest and what they decide | `projects`, `project_competitors`, `runs`, `recommendations`, `plan_items` |

A new client means new rows, not new tables. Best Buy's pages are loaded once and reused by every project that compares against Best Buy.

**Kinds of data:**

| Kind | Who writes it | Examples | Rule |
|---|---|---|---|
| **Raw** | loaders, from scraped/API files | pages, page_stats, keyword_stats, rankings | replaced on reload, never edited by hand |
| **AI / calculated** | AI models, rules jobs | `page_subcategories` (source='ai'), recommendations | tagged with `source`, re-generated, frozen per run |
| **User** | people, through the API | `plan_items`, human recommendations | never overwritten by a reload |

## 3. Data files → loaders → tables

All loaders live in `app/loaders/` and run as `python -m app.loaders.<name> <args>`.
Each one checks the **whole file first** and writes nothing if any row is bad. All are **re-runnable**.

| File (in `categorization/`, not in git) | What it is | Loader | Fills |
|---|---|---|---|
| `bestbuy_pages_all.jsonl`, `target_pages_all.jsonl`, `pages_all(Walmart).jsonl` | Crawled category pages: URL, meta, h1/h2, breadcrumb, canonical, plus DataForSEO traffic per page | `pages <file> <domain> <name>` | `sites`, `pages`, `page_stats` (4,855 / 8,445 / 17,626 pages) |
| `target_tree_kitchen_appliances.csv` (built by `scripts/build_tree.py` from `target_types_kitchen_appliances.csv` + Target's crawled menu) | Target's subcategory **tree**: root "Kitchen Appliances", 16 menu groups, the 124 product types; 4 levels deep | `subcategories <file> target.com` | `subcategories` (141 nodes) |
| `golden/v2/golden_v2_fixed.jsonl` | 500 hand-labelled pages: subcategory + grade 1–3, brand/hub flags | `golden_matches <file>`, `page_types golden <file>` | `page_subcategories` (source='golden'), `page_type_labels` |
| `pages_all(BestBuy)_categorized.jsonl`, `pages_all(Target)_categorized.jsonl` | AI mapper output: subcategory + confidence per page (in-scope pages only) | `ai_matches <file>` | `page_subcategories` (source='ai'): 274 Best Buy + 71 Target |
| `keywords/out/export/keywords.csv` | DataForSEO keywords seeded per subcategory: volume + each site's best Google position | `keywords <file>` | `keywords`, `keyword_stats`, `keyword_subcategories`, `rankings` (605 kw, 993 rankings) |
| `sites/raw/historical_rank_overview/*.json` (fetched by `scripts/site_history.py`) | DataForSEO Labs domain history: per site and month, organic/paid keywords, estimated traffic, traffic cost, keywords by position | `site_stats <files>` | `site_stats` (Target, Best Buy, Walmart: Nov 2024 to Nov 2026) |
| `seeds/seed_projects.sql` (repo) | The first project: Target – Kitchen Appliances vs Best Buy + Walmart | `python -m app.jobs.seed` | `projects`, `project_competitors` |

Then `python -m app.jobs.run_rules <project_id>` writes `runs` + `recommendations`.
`python -m app.jobs.check_tree ../target_types_kitchen_appliances.csv [project_id]` checks the tree against the type list (every type present, `source` right, each status recomputed from raw rows, hints where a gap may be a missing label). Read-only; exits 1 on an error.

**Mapper accuracy vs golden:** Best Buy 93.0%, Target 87.8%.

## 4. How the tables connect

```mermaid
erDiagram
  sites ||--o{ pages : "has"
  sites ||--o{ site_stats : "monthly history"
  sites ||--o{ subcategories : "owns taxonomy"
  sites ||--o{ rankings : "ranks"
  pages ||--o{ page_stats : "dated snapshots"
  pages ||--o{ page_subcategories : "labelled as"
  pages ||--o{ page_type_labels : "brand/hub"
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

**`page_stats`**: dated performance snapshot per page (DataForSEO). UNIQUE `(page_id, as_of)`. Columns: `est_monthly_traffic`, `ranking_keywords_count`,
`ranks_in_google`, `pos_1`, `pos_2_3`, `pos_4_10`, `pos_11_100`, `source`. Read the latest row with `LEFT JOIN LATERAL ... ORDER BY as_of DESC LIMIT 1`.

**`keywords`**: one search term. NK `keyword` (CHECK: lower-case, trimmed). Columns: `brand` (NULL = generic).

**`keyword_stats`**: PK `(keyword_id, as_of)`. Columns: `search_volume` (monthly avg, Google US; **NULL = no data**; the export writes 0 for that, and the loader converts it),
`serp_features[]` (ai_overview, popular_products…). A row also means "we ran the SERP check that day".

**`rankings`**: a site's **best** organic position for a keyword on a date. PK `(keyword_id, site_id, as_of)`. FK `(keyword_id, as_of)` → `keyword_stats`.
Columns: `position` (1–100, organic rank), `page_type` (category/landing/search/product/content), `display_url` (matched crawl URL, or Google's breadcrumb text,
because **Google hides the real link**), `title`, `results_in_top50`. **No row = not in the top 50.** There is no `page_id` on purpose: no screen needs the page, and the URL can't be recovered reliably.

**`site_stats`**: one month of a whole site's Google US performance (DataForSEO Labs `historical_rank_overview`). PK `(site_id, month)`, `month` = first day of the month (CHECK).
Columns: `organic_keywords`, `organic_traffic` (estimated, rounded), `organic_traffic_cost`, `organic_pos_1`, `organic_pos_2_3`, `organic_pos_4_10`, `organic_pos_11_100`,
`paid_keywords`, `paid_traffic`, `paid_traffic_cost`, `source`. Fetch with `python3 scripts/site_history.py [domains] --months 24` (about $0.15 per site, cached), then load.
Not in it yet: ranking pages, traffic by page type, backlinks/authority (different endpoints, no history).

### Per taxonomy

**`subcategories`**: tree node. FK `site_id` (whose taxonomy), `parent_id` (self). UNIQUE NULLS NOT DISTINCT `(site_id, parent_id, name)`, so two roots can't share a name either.
`name` is kept exactly as in the source CSV. No `created_at` games: the taxonomy is loaded, not edited.
Target's tree is the **hybrid** layout: Target's own menu (from the crawled breadcrumbs) is the frame, the 124 product types are placed in it, and parts/accessories sit under their appliance
(Fryers > Air Fryers > Air Fryer Inserts) instead of Target's single "Kitchen Appliance Parts & Accessories" bucket. A type that *is* a menu node takes its place (no "Air Fryers > Air Fryers").
`scripts/build_tree.py` holds the placement and marks each type `labels` (a labelled Target page agrees), `hybrid-move` or `name` (46 placed by name only: review these).
**Names are unique per site** (ai_matches, golden_matches and keywords look nodes up by name). The loader matches by name and **moves** existing rows (keeps their ids), so labels, keyword links and recommendations survive a re-shape. It never deletes a node.
Group nodes (e.g. Fryers, Coffee & Espresso Makers) have no labels or keywords of their own yet; the API rolls their children's numbers up.
`display_name` = what the client's site calls the node ("Espresso Machines" for our "Espresso Makers"; NULL = same as `name`): the frontend shows it, loaders keep using `name`.
`source` = where the node came from: `client_site` (scraped from the client's site: its product-type list or its menu) or `ai` / `human` (a node **we propose**, not on the client's site; CHECK). All 141 today are `client_site`: the 125 types come from Target's own product-type list, the 16 groups from its menu.
`url` = the client's own menu page for the node; NULL = no menu page (most of the 125 types have none, which is not the same as "not Target's"). The API derives `placement` per node: `added` (source ai/human) / `moved` (the client's page sits under another parent) / `same`. The sidebar marks added (dashed ring) and moved (solid ring) nodes, and its **Show content gaps** switch, when off, hides gap nodes (status `gap`) and `added` nodes; a hidden node's children that are not gaps move up to its parent. Today: 140 same, 1 moved, 0 added.

**`page_subcategories`**: "page X is about subcategory Y, says Z". UNIQUE `(page_id, subcategory_id, source)`. `source` ∈ golden / ai / human.
`grade` 1–3 (required for golden), `confidence` 0–1 (required for ai), `is_primary` (at most one primary per page and source: partial unique index).
Confidence is kept raw. Bucketing it into grades was rejected because the cut-offs would be arbitrary.

**`page_type_labels`**: PK `(page_id, source)`. `is_brand`, `is_hub`, `confidence` (ai). The structure rule only compares pages that are neither brand nor hub.
Golden has 500 pages. **AI (Jev) labels are not loaded yet**, so structure suggestions are off. Promo pages ("Back To School") need an `is_promo` flag that doesn't exist yet.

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

## 6. Rules the database enforces (so the API doesn't have to)

CHECK constraints (allowed values, golden needs grade, ai needs confidence, human rows have no run…), UNIQUE constraints (natural keys, no duplicate plan items),
partial unique index (one primary label per page and source), composite FK (ranking ⇒ checked keyword+date), and 4 plpgsql triggers:
`check_project_consistency`, `check_competitor_not_client`, `check_recommendation`, `check_plan_item`.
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
        │   rules-v2 today · AI system later (verdicts, proposed subcategories)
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
| Categories (the subcategory list) | `GET /projects/{id}/subcategories` | tree CTE + project_pages (coverage) + keywords/rankings (gap summary). Flat list with `parent_id`, `level`, `child_count`: the sidebar builds the tree. Every number is **rolled up** over the node's subtree (each page/keyword once), except `status`: a product type (own keywords or labels) is judged on its own page and keywords, the same scope as the content-gap rule, and only menu groups roll up. **Status is decided by traffic** (`ranking_status`): the client's traffic against the best competitor's. For a product type that is each site's main page (its highest-traffic own page, the one `page-rows` shows); for a menu group it is the summed traffic under it. `performing` = the client earns at least as much (ties go to the client), `potential` = a competitor earns more, `not-ranking` = the client has a page earning under `MIN_TRAFFIC` (10) visits a month, `gap` = no client page while a competitor has one or ranks for the node's keywords. The frontend's copy of the threshold is `MIN_TRAFFIC` in `domain/compare.ts`; `tests/test_api.py` checks the two match |
| Subcategory | `GET /projects/{id}/subcategories/{subcategory_id}`, `GET /projects/{id}/subcategories/{subcategory_id}/page-rows` | project_pages, keywords, rankings. The detail includes the node's subtree; each page says which node it is labelled with. `page-rows` is the page-level table: one row per node in the subtree with its own pages or keywords (so no page counts twice), its status (the tab it goes in), its top generic keyword, and each site's main page for it. (`GET /projects/{id}/keywords` still exists; the screen no longer uses it) |
| Competitors | `GET /projects/{id}/competitors` | project_pages + rankings, plus each site's latest `site_stats` month and organic traffic. `ranking_pages` is `null` until DataForSEO's domain overview is loaded; traffic by page type is sample data on the screen until ranking pages are classified (see §9) |
| Action plan | `GET /projects/{id}/recommendations`, `GET/POST /projects/{id}/plan-items`, `PATCH/DELETE /plan-items/{id}` | current_recommendations, plan_items |
| Overview | `GET /projects/{id}/overview?site_id=&months=24` | `site_stats` (+ `pages` for the category-page count). Same tiles/order as the design; raw numbers, changes are year over year. Each KPI's `history` (one value per month of `traffic.months`) feeds the chart when its tile is picked: total traffic, organic and paid keywords today, `null` for the rest. Authority, ranking pages, backlinks, referring domains come back `null` until that data exists |
| Audit | not yet | needs page audit data; the screen shows labelled sample data |

## 8. Changing the schema

Never edit the baseline SQL (`migrations/sql/`, `0001_baseline.py`). To change something:
edit `app/models.py` → `alembic revision --autogenerate -m "..."` → **read and fix the file** (autogenerate can't see CHECKs, triggers, views) →
`alembic upgrade head` → `alembic check` must say "No new upgrade operations detected".
A database built from the old `db/*.sql` files has the old names (`categories`, `page_category_map`…): drop it and rebuild with Alembic + the loaders.

## 9. Status (2026-11-30)

**Built and loaded:** all 16 tables + 2 views, Target's subcategory tree (hybrid, 141 nodes, 4 levels), `site_stats` (24 months, 3 sites), Target/Best Buy/Walmart pages, Target taxonomy, golden + AI labels (Target, Best Buy), keywords + rankings, project 1, rules-v2 (21 content gaps).

**Waiting on data / decisions:**

| Item | Unblocks | Notes |
|---|---|---|
| Walmart pages → Target subcategories (`pages_all(Walmart)_categorized.jsonl`) | Walmart in coverage, gaps, Competitors | load with `ai_matches`, no schema change |
| More site-level data (`site_stats` has the monthly history) | Ranking pages KPI, Competitors traffic-by-page-type, backlinks KPIs | ranking pages: Labs domain overview (current only). Page type: classify the site's ranked URLs ourselves. Backlinks/authority: separate Backlinks API (MVP?) |
| Jev page types (brand/hub, + `is_promo`) | structure suggestions | `page_types ai <file>`, plus a revision adding `is_promo` |
| Page audit crawl | Audit screen, page_fix suggestions | goes into `recommendations` (rec_type='page_fix') |
| AI verdict system | proposed_subcategory suggestions | a generator writing runs + recommendations |

## 10. Data quirks to remember

- **Walmart breadcrumbs don't start with the site name**, so depth isn't comparable with Target/Best Buy. Check this before structure rules use Walmart.
- **Hub pages** (e.g. Target's "Coffee & Espresso Makers") get no AI subcategory label.
- **Target mostly ranks with `landing` pages** (155 of 196 rankings), probably `/s/` search pages that aren't in our crawl.
- **Keyword coverage, top 50:** Walmart 84%, Best Buy 48%, Target 32%.
- **The keyword export file in Numbers format** has a `.csv` name but is not a CSV. Use `keywords/out/export/keywords.csv`.
- **`site_stats` caveats:** Nov 2024 (the first month) is far below Dec 2024 for every site; treat it as incomplete. Paid numbers are patchy (Target goes from ~20K paid keywords to under 100 in Feb 2025), so show paid with a warning or not at all.
- **Postgres transactions don't nest.** A `COMMIT` inside a script run inside another transaction commits the outer one. The baseline strips the SQL files' own BEGIN/COMMIT for this reason.

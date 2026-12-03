# Baby Products pivot: data audit, wiring and backend plan

Written 2026-12-03, after the switch from *Target – Kitchen Appliances vs Best Buy + Walmart* to
**Target – Baby Products vs Walmart**. §1–§7 are the study and the plan as written before building;
[`DESIGN.md`](DESIGN.md) describes the system as it is now.

## 0. Status: built 2026-12-03 (phases 1–4)

Decisions taken (the recommended defaults of §6):
1. **Fresh database:** `metamenu_baby` (the `.env` default). The Kitchen build stays in `metamenu`; both are at revision `0005`.
2. **Labels from the JSONL, metrics from `fact_pages.csv`.** Still worth asking for workbooks rebuilt from the final JSONL.
3. **Manual overrides stay `ai`** (the mapper's final answer); their method is kept in `page_mappings.method`.
4. **Status:** product types (`product_type_id` set) on their own main page; every other node on rolled-up traffic.
   The page-level table judges each row on its own main pages, so rows always agree with their cells.
5. **Both counts:** coverage has `pages` (URLs) and `collections`; the screens still show `pages`.
6. **Facet pages:** page-level topic rows since 2026-12-03 (`app/topics.py`: brand, size, type… matched across sites); as tree nodes or recommendations still open. `app.jobs.check_label_depth` lists topics the two sites file at different depths (fix in the mapper).
7. **Overview / Competitors:** done 2026-12-03 for Target from the team's site sheet (`site_sheet`, revision `0008`); Walmart waits for its sheet.

What was built:
| Piece | Where |
|---|---|
| Revision `0005_baby`: `subcategories.code/product_type_id`, page collection/filter/page-type columns, `page_facets`, `page_mappings`, SEMrush `page_stats` columns (`pos_*` nullable), `page_type_labels.is_promo`, AI labels without confidence, `project_pages` view + 4 columns | `migrations/versions/0005_baby.py`, `app/models.py` |
| Loaders: `semrush_pages`, `mappings` (labels, spans, verdicts, facets, AI page types, node URLs), `subcategories` dim_taxonomy format matched on `code` | `app/loaders/` |
| Seed Target – Baby Products vs Walmart (Kitchen seed → `seeds/legacy/`), `TAXONOMY_ROOT=Baby Products` | `seeds/`, `app/config.py`, `.env.example` |
| API: product-type status scope, main page = unfiltered first, `collections`, keyword fallback from `top_keyword`, `code`/`product_type_id`/`is_filtered` in responses, Overview category pages = mapped pages, "parent has no page" = same placement | `app/routers/subcategories.py`, `common.py`, `overview.py`, `app/schemas.py` |
| Rules: content gaps check the client's whole subtree (38, the workbook's `gap_target` exactly), structure skips promo pages and prefers unfiltered pages (53), new proposed subcategories (15) | `app/jobs/run_rules.py` |
| Tests: keyword tests skip without keyword data; Baby checks (leaves = product types, collections ≤ pages, spans never roll up, main page unfiltered, proposals, match with `compare_node.csv`) | `tests/test_api.py` |
| Frontend: regenerated API types, sidebar counts product types (283), audit/subcategory links use real ids | `design/apps/web/src/` |

Checked: `alembic check` clean, upgrade/downgrade round trip; `pytest` 20 passed / 7 skipped on Baby, 21 / 6 on Kitchen;
frontend typecheck, 181 unit tests and lint pass; All categories, Category and Subcategory render Baby data in the browser.

Left: Walmart's site sheet, rebuilt workbooks, facet pages, accepting proposals into the tree, keywords, audit crawl
(see DESIGN.md §9).

---

## 1. Summary

- **The frontend is already on the new design.** The repo's `design/design-reference/*.dc.html` boards are the
  same as the new canvas export (`data/reference/Metamenu Taxonomy Target Demo(1).html`, 7 boards: Overview, Competitors,
  Category, Subcategory, Action plan, Page audit, All categories); their visible text is identical. Every screen
  except Overview reads the existing API, and the API is generic (any client, any competitors, any tree depth).
- **The backend is generic but its loaders and some rules are Kitchen-shaped.** The new Baby files have a
  different format (one mapping JSONL + per-URL SEMrush CSVs, a 4-level neutral taxonomy with node ids, labels
  at any depth, filter-variant URLs, multi-category pages). None of it loads with today's loaders.
- **The local database still holds the Kitchen build** (project 1, 141 nodes, 30,926 pages of Target/Best Buy/Walmart).
  664 Baby URLs already exist in it from the Kitchen crawl. **Rebuild the database for Baby** rather than mixing.
- **Data we have is enough for Categories, Category, Subcategory (overview tab), content gaps, proposed
  subcategories and the Action plan.** Missing: Overview/site-level data (coming), keyword/SERP data,
  page audit crawl, any page-level history.

## 2. The new data, file by file

All under `data/baby/` (moved there from `categorization/New Data (Baby Category)/`; `data/README.md` maps each file). The mapping workbooks are built by
`Scraping/Matching/build_mapping_sheet.py` and `build_compare_sheet.py`; their contract is
`Scraping/Matching/SCHEMA.md` (read it: it fixes the keys and the metric rules below).

### 2.1 `Baby_Products_Taxonomy.xlsx`

| Sheet | Contents | Use |
|---|---|---|
| Taxonomy | Category › Subcategory › Sub-subcategory › Product type ID. **29 categories, 182 subcategories, 156 sub-subcategories; 283 leaf product types (`BP-0001`…`BP-0283`)**. A blank third level is intentional (the subcategory is the leaf). Names are unique across all levels. | The project tree: root "Baby Products" + 367 nodes = **368 nodes** |
| Tagging rules | 28 rules the mapper follows (collections vs types, facets are attributes, safe-sleep ban, parts…) | Reference only. Explains why brand/size/age pages map to their parent type |
| Retailer references | Target/Walmart baby hub URLs; SEMrush Organic Pages exports, US, 1 Dec 2026: Target 13,182 URLs (`/c/`), Walmart 16,979 (`/browse/`, `/cp/`, `/shop/`) | Provenance |
| Retailer demand | Per category: ranking pages, organic traffic, share, leader, traffic per page for both sites | **Not** the same method as the mapping (URL-path matching, filter pages roll up to their parent). Don't validate the API against it |
| Page modifiers | Which facets draw traffic: brand strongest, then age/stage; **diaper size is a clear Walmart win** (dedicated size pages, 7,470 visits vs Target 1,261) | Input for proposed pages (§5.4) |

### 2.2 `baby-20261203T071958Z.jsonl` (the mapper output, newest labels)

30,870 rows, one per URL (Target 13,182, Walmart 17,688), no duplicates. Fields:
`retailer, url, unit_id, status, division, category, subcategory, sub_subcategory, product_type_id, scope,
spans_categories, proposed_term, page_type, base_page_type, facets[], flags[], h1, breadcrumb (" > " string),
active_filters[], evidence[], reason, candidates[], method, page_status, taxonomy_version, rules_version`.

| Field | Values (count) |
|---|---|
| `status` | mapped 26,918 · excluded 3,820 · review 132 |
| `scope` | parent_collection 13,336 · single_type 9,879 · multi_category 3,293 · out_of_scope 2,616 · mixed_divisions 1,204 · division_hub 411 · unknown 131 |
| deepest label (mapped) | division 3,704 · category 8,251 · subcategory 12,335 · sub-subcategory 2,628; `product_type_id` set on 9,878 (leaf) |
| `page_type` | category_page 22,488 · curated_shop 1,719 · category_hub 1,698 · deals 1,261 · brand_shop 700 · character_shop 684 · gifts_registry 683 · new_trending 634 · seasonal_occasion 515 · business_b2b 360 · not_a_collection 128 |
| `facets[].type` | brand 17.6K · color 5.1K · gender 4.3K · age_stage 1.6K · deal 1.4K · feature_claim 1.0K · size 0.7K · … |
| `flags` | page_type_uncertain 1,074 · taxonomy_gap 399 (all with `proposed_term`) · order_unstable 201 · partial_evidence 70 · spanish_page 56 · fetch_failed 49 · crosslist_KA-0159 32 · safe_sleep_compliance 2 |
| `method` | jev / code:exact+jev / code:alias+jev … ; **override:manual 1,134** (human corrections) |
| `page_status` | ok 18,345 · ok_no_jsonld 12,373 · failed 67 · ok_lang_es-US 56 · no_page_content 26 · no_grid 3 |
| confidence | No single field. 22,873 mapped rows carry it in `evidence` ("jev node: … (0.96)"); 4,045 don't (mostly code/manual matches) |

**No traffic, meta description, h2, canonical or robots in this file.** Those that exist come from the CSVs below.

### 2.3 `workbooks/output_target/`, `output_walmart/`, `output_compare/`

| File | Grain | Key contents |
|---|---|---|
| `fact_pages.csv` | URL (same 30,870 URLs as the JSONL) | taxonomy `node_id` (`BP.02.01`), mapping columns, `is_filtered`, `filter_type/value`, `facet_*`, `h1`, breadcrumb split `retailer_l1…l5` + `breadcrumb_depth`, `products_on_page`, `total_results`, `meta_title`; **SEMrush**: `traffic`, `traffic_pct_of_site`, `keywords`, `traffic_change`, intent split, `top_keyword`, `primary_intent`, `answer_engines`, `llm_prompts`; `snapshot_date` 2026-12-03; `page_id` = sha1(url)[:16] |
| `dim_taxonomy.csv` | node (368) | `node_id`, `parent_id`, `level`, `node_name`, `is_leaf`, `product_type_id`, `n_leaves_under`. Identical for both retailers |
| `dim_collections.csv` | `unit_id` (one retailer collection + its filter variants): Target 1,980, Walmart 3,229 | base/top URL, node, filter mix, `assortment_size`, traffic |
| `bridge_page_spans.csv` | (multi-category page, category): Target 5,257, Walmart 7,030 | which categories a division-level page touches |
| `agg_node.csv` | node | exact vs rollup pages/traffic, `coverage` (dedicated page / only via child pages / only via parent page / no page), leaf coverage, top URL/keyword |
| `gaps_taxonomy_nodes.csv` | node | nodes with no page of their own + nearest ancestor that has one (Target 90, Walmart 81) |
| `gaps_proposed_terms.csv` | term | product types a retailer has pages for that the taxonomy lacks (Target 107, Walmart 58, 4 shared) |
| `review_queue.csv` | URL | review rows and flagged rows, by traffic (Target 744, Walmart 1,308) |
| `output_compare/compare_node.csv` | node | Target vs Walmart: `presence`, `gap_target`/`gap_walmart`, leader, diffs. **The numbers the API must reproduce** |

Headline numbers (mapped pages only): Target 11,612 URLs / 345,351 visits a month; Walmart 15,305 / 257,794.
Categories: Target leads 19 of 29, Walmart 10. **38 nodes where Walmart has a page and Target has none**
(16 subcategories, 22 sub-subcategories); 29 the other way. Biggest Walmart leads: Diapers & Training Pants
(11.4K vs 44.0K), Baby Formula (9.7K vs 14.6K), Wipes & Diapering Supplies (8.0K vs 11.6K).

### 2.4 Things to know before loading

1. **The JSONL is newer than the CSVs.** ~100 URLs differ, almost all `override:manual` corrections applied
   after the workbooks were built. Labels must come from the JSONL; SEMrush metrics from `fact_pages.csv`
   (joined on URL). Better: ask for the workbooks to be rebuilt from the final JSONL so both agree.
2. **Most mapped URLs are filter variants.** Target: 11,320 of 11,612 mapped URLs are filtered (brand, color,
   size…), only 292 are unfiltered base pages; 10,223 earn under 10 visits a month. Walmart: 13,276 of 15,305
   filtered. A "page count" of URLs is mostly filter variants; collections (`unit_id`) are the real pages.
3. **Labels sit at any depth.** `parent_collection` pages are labelled with a category or subcategory node (the
   page spans several types), `single_type` with a leaf. `multi_category` / `division_hub` pages sit at the root.
   SCHEMA.md rule: **multi-category pages count only at the root**; their per-category exposure comes from the
   spans bridge and is never added to rollup traffic.
4. **Excluded and review rows are not labels.** `out_of_scope` / `mixed_divisions` (SEMrush pulled by "baby":
   BaBylissPRO, Babybel…) and `review`/`unknown` get no subcategory.
5. **Breadcrumbs start at the department on both sites** ("Baby > …", "Clothing, Shoes & Accessories > …"),
   never the site name, so depth is comparable between Target and Walmart in this data (the Kitchen-era
   Walmart depth quirk does not apply). 321 Walmart and 48 Target URLs have no breadcrumb.
6. **SEMrush traffic is modelled, one snapshot (2026-12-03), no history per page.** `keywords` = keywords the URL
   ranks for; there are no positions per keyword.
7. **URL collisions with the current DB:** 291 Target and 373 Walmart Baby URLs are already in `pages` from the
   Kitchen crawl (`pages.url` is unique across sites).

## 3. Screens → data → status

✅ works with Baby once loaded · 🔧 needs a backend change · ⏳ waiting on data · 🧪 sample data on screen today.

### All categories (`/projects/:id/categories`, `GET …/subcategories` + recommendations + plan-items)
| Element | Field | Baby source | Status |
|---|---|---|---|
| 4 KPI tiles (client traffic, total gap, categories led, share) | root's children `coverage[].traffic` | `page_stats.est_monthly_traffic` (SEMrush) rolled up | ✅ |
| Priority buckets, quadrant chart, table (29 categories) | same, `domain/categories.ts` tiers (10K / 3K) | same | ✅ |
| Pages per site in the table | `coverage[].pages` | page labels | 🔧 counts filter-variant URLs (see §5.3) |
| "+ Add" per category | plan-items POST | — | ✅ |

### Category (`/categories/:id`, `GET …/subcategories`)
| Element | Field | Baby source | Status |
|---|---|---|---|
| Traffic gap to the leader, Organic traffic / Ranking pages / Traffic per page bars | node `coverage` | SEMrush via labels | ✅ (🔧 page count) |
| Status buckets + child table (status, URL, per-site traffic + pages, gap, + Add) | child `status`, `url`, `coverage`, content_gap recs | labels + rules | 🔧 status scope for nodes with own labels (§5.3); 🔧 `url` empty (no client menu URLs in the taxonomy) |
| AI visibility (ChatGPT / AI Overviews) | computed in the board's script but not rendered | `llm_prompts`, `answer_engines` exist in `fact_pages.csv` | not in the design today |

### Subcategory (`/subcategories/:id`, detail + page-rows + recommendations)
| Element | Field | Baby source | Status |
|---|---|---|---|
| KPI tiles: your traffic, competitor traffic, gap, keywords per site | detail `pages` (main page per site) `traffic`, `ranking_keywords` | SEMrush `traffic`, `keywords` | ✅ (🔧 main page choice) |
| Page-level table + 4 status tabs | `page-rows` | labels + SEMrush | ✅ rows; 🔧 `main_keyword` comes from `keyword_subcategories` (empty for Baby) → fall back to the main page's `top_keyword` |
| Your page vs competitor pages (match review, confidence) | detail `pages[].confidence` | evidence-parsed confidence | 🔧 confidence is optional now (§5.1) |
| Category structure (breadcrumb depth, recommended breadcrumb) | `pages[].breadcrumb`, structure recs | breadcrumb string split on " > " | ✅ display; 🔧 structure rule needs page-type labels (derivable now, §5.4) |
| Page audit and schema tab | mocks | — | 🧪 ⏳ audit crawl. `page_status` ok vs `ok_no_jsonld` could drive "structured data present" |

### Competitors (`GET …/competitors`)
| Element | Baby source | Status |
|---|---|---|
| Traffic a month per site ("Site traffic") | `site_stats.total_traffic` | ✅ Target (site sheet); ⏳ Walmart's sheet |
| Ranking pages, traffic per page | `site_stats.ranking_pages` | ✅ Target; ⏳ Walmart |
| Collection page performance + 24-month chart | `mocks/competitors.ts` | 🧪. Baby-scoped current numbers could come from pages + page_stats; no history exists |

### Overview (`GET …/overview`) — ✅ Target's site sheet (`data/sites/overview/`, Ahrefs): all 8 tiles with 24 months, total traffic as one line (no organic/paid split), Authority = Domain Rating, Category pages = the sheet's site-wide count.
### Action plan — ✅ generic (plan-items, recommendations, tree for opportunity). Opportunity "keywords" = top competitor's `ranking_keywords` (SEMrush) ✅.
### Page audit — 🧪 ⏳ audit crawl.
### Sidebar — ✅ tree; 🔧 count shows all client nodes minus root (367); the design shows **283** (product types) → count nodes with a `product_type_id`.

## 4. What is missing (data)

| Missing | Blocks | Plan |
|---|---|---|
| Walmart's site sheet (Target's arrived 2026-12-03) | Overview for Walmart, Competitors' Site traffic row | `site_sheet <file> walmart.com` |
| Keyword/SERP data for Baby (volume, positions per site) | keyword gaps, `KeywordSummary`, status "gap" from keywords, main keyword | Not planned yet. Until then statuses are page-traffic only; SEMrush `top_keyword` per page fills the label |
| Page audit crawl (content elements, schema, technical checks) | Audit screen, audit tab, page_fix recs | ⏳ |
| Page-level history | any trend per category | none; SEMrush is one snapshot |
| Golden labels for Baby | mapper accuracy number | none; `override:manual` rows are the human signal |
| Client menu URL per node | `subcategories.url`, placement "moved" | derive: Target's main unfiltered collection page for the node (from `dim_collections` / labels) |

## 5. Backend changes needed

### 5.1 Schema (one Alembic revision, `0005_baby`)
| Table | Change | Why |
|---|---|---|
| `subcategories` | + `code` (`BP.02.01`, UNIQUE per site), + `product_type_id` (`BP-0001`, NULL on groups) | Stable keys from the taxonomy; loaders match on `code` instead of name |
| `pages` | + `collection_key` (`unit_id`), `page_type`, `is_filtered`, `filter_type`, `filter_value`, `products_on_page`, `total_results`, `has_jsonld` | main-page choice, collection counts, brand/hub/promo flags, audit hint |
| `page_facets` (new) | `(page_id, facet_type, value, source)` | brand/size/age demand, proposed facet pages |
| `page_mappings` (new) | per page and mapping version: `status, scope, method, reason, flags[], candidates jsonb, proposed_term, taxonomy_version, rules_version` | keeps excluded/review pages and the mapper's reasoning without abusing `page_subcategories` |
| `page_subcategories` | allow `source='ai'` without confidence (drop `page_subcategories_ai_has_confidence`) or add a `mapper` source; `override:manual` rows → `source='human'`? (decide, §6) | 4,045 mapped rows have no confidence |
| `page_subcategories` (spans) | multi-category spans as `is_primary = false` rows | exposure per category without touching rollups (the API counts primary only) |
| `page_stats` | + `top_keyword`, `traffic_change`, `traffic_pct_of_site`, `intents jsonb`, `llm_prompts`, `answer_engines text[]`; `pos_*` nullable (SEMrush gives no buckets) | SEMrush columns; 0 would claim "no rankings" |
| `page_type_labels` | + `is_promo`; fill `source='ai'` from `page_type`/facets | switches the structure rule on |

### 5.2 Loaders and config
- `config` / `.env.example`: `TAXONOMY_ROOT=Baby Products`.
- `subcategories`: add a reader for `dim_taxonomy.csv` (node_id, parent_id, node_name, product_type_id); root "Baby Products" on `target.com`.
- New `semrush_pages <fact_pages.csv> <domain> <name>`: upserts `sites`, `pages` (+ new columns, breadcrumb split on " > ", h1 as a one-item array, fetch_status from `page_status`), `page_stats` (source `semrush`, as_of `snapshot_date`), `page_facets`.
- New `mappings <jsonl>`: `page_mappings` for every row; primary `page_subcategories` for `status = mapped` at the deepest named level (division → root); span rows from `spans_categories`; confidence parsed from evidence. Validates first, writes in one transaction, replaces rows for the URLs in the file (like `ai_matches`).
- `page_types ai` from the JSONL (`brand_shop` or a brand filter → brand; `category_hub`/`division_hub` → hub; deals, seasonal, gifts, new_trending, character_shop, curated_shop → promo).
- `seeds/seed_projects.sql`: project **Target – Baby Products**, competitor `walmart.com` only.
- Kitchen-only loaders (`golden_matches`, `keywords`, old `pages`, `ai_matches`) stay for history; README moves them to a legacy section.

### 5.3 API semantics (`app/routers/subcategories.py`, `competitors.py`, `overview.py`)
1. **Status scope.** Today a node with its own labels is judged on its own main page. With Baby, categories and
   subcategories have their own labels (`parent_collection` pages), so "Car Seats" would be judged on one page.
   Proposal: leaves (`product_type_id` set) on their own main page; every other node on rolled-up traffic, the
   number the Category screen shows.
2. **Main page = the unfiltered collection page**, not the highest-traffic URL (Walmart's top URL for Car Seats is
   "All Graco Car Seats", a brand page). Prefer `is_filtered = false`, then highest traffic.
3. **Page counts.** Return both URLs and collections (`count(DISTINCT collection_key)`); decide which the
   screens show (Category bars say "Ranking pages").
4. **`main_keyword`** falls back to the main page's SEMrush `top_keyword` when the node has no keywords.
5. **`url`** per node = the client's main page for the node (no menu URLs in the taxonomy). `placement` then
   compares breadcrumbs as today.
6. Schemas: add `code`, `product_type_id` to `SubcategoryNode`/`SubcategoryRef`; `pnpm gen:api`.
7. `overview.category_pages` counts every page of the site; restrict to mapped pages in the project tree.
8. Root coverage includes multi-category/division-hub pages (counted only at the root, per SCHEMA.md). ✅ already.

### 5.4 Recommendation generators (`app/jobs/run_rules.py`, new generators)
- **content_gap** works unchanged on own labels → expect ~38 nodes (`gap_target` in `compare_node.csv`). Add the
  "only via parent page" nuance to the evidence text.
- **structure** switches on once `page_type_labels` (ai) exist; depth is comparable (§2.4.5). Re-check the
  "Back To School" promo exclusion with `is_promo`.
- **proposed_subcategory** (new): from `taxonomy_gap` rows / `gaps_proposed_terms.csv`, Walmart-only terms first
  (e.g. Toddler Nap Mats, Diaper Fasteners). Accepting one creates a `source='ai'` node (dashed ring in the sidebar).
- **facet pages** (new, design shows "Size 6 diapers" / "Size 2 diapers" as gap nodes under Diapering): Walmart
  dedicated size/brand/age pages with traffic where Target has only a filter. Needs a decision on how they appear
  (proposed nodes vs rows in the page-level table).

### 5.5 Tests and frontend touch-ups
- `tests/test_api.py` is mostly data-agnostic; keyword and overview tests need keyword data / `site_stats`
  (skip when absent). Add checks that rollups match `compare_node.csv` per category.
- Frontend: `paths.subcategory` default id 70 (Microwave Ovens) and `paths.audit` default `french-door` are Kitchen
  leftovers; sidebar count (283); otherwise generic.

## 6. Decisions to make before building

1. **Fresh database for Baby?** (recommended) or keep the Kitchen project next to it. Old files are in `data/kitchen/`.
2. **Label source:** JSONL for labels + `fact_pages.csv` for metrics, or have the workbooks rebuilt from the final JSONL first.
3. **Manual overrides:** keep as `ai` (one labeller, the mapping pipeline) or load as `human`?
4. **Status scope** for non-leaf nodes (§5.3.1).
5. **Page counts:** URLs or collections on screen?
6. **Facet pages** (diaper sizes, brands): proposed nodes, table rows, or later?
7. **Competitors/Overview:** Target done from its site sheet; Walmart waits for its own (not DataForSEO: two tools don't compare).

## 7. Order of work

| Phase | Work | Done when |
|---|---|---|
| 0 | Decisions in §6; rebuilt workbooks if chosen | — |
| 1 | Revision `0005_baby`, models, `dim_taxonomy` reader, `semrush_pages`, `mappings`, `page_types ai`, seed, config. Fresh DB load | counts match §2 (30,870 pages, 368 nodes, 26,918 mapped) |
| 2 | API semantics §5.3, schemas + `pnpm gen:api`, tests | per-category rollup traffic and pages equal `compare_node.csv`; Categories/Category/Subcategory render Baby data |
| 3 | Generators: content_gap check, structure on, proposed_subcategory | ~38 content gaps; proposals visible as added nodes |
| 4 | Frontend touch-ups (§5.5), e2e smoke on Baby | `pnpm test`, `pnpm --filter web e2e` pass |
| 5 ✅ | Target's site sheet → `site_stats` (revision `0008`, `site_sheet`) → Overview + Competitors | Overview renders all 8 tiles (Walmart: ⏳ its sheet) |
| later | Keywords/SERP, audit crawl, facet pages | — |

## 8. Proposals: accept, dismiss, restore (built 2026-12-03)

Follows the design: proposed nodes sit in the tree as content gaps with the "Not on Target's site" ring, the Category table and the
proposal's own page offer "+ Add" / "Add to action plan", accepted ones are "New page" rows in the Action plan, and the design system's
`ProposalCard` lists them. How it works: DESIGN.md §5 "Proposed subcategories"; code in `app/proposals.py`, `app/routers/proposals.py`,
revision `0006_proposals`, frontend `components/ProposalsCard.tsx`, `domain/proposals.ts`, `useProposalActions` in `api/mutations.ts`.

Decisions: accepted is **derived from the plan** (never stored), so the Action plan's Remove can't leave a stale "accepted"; dismissing is a
timestamp on the node and the **database** refuses to dismiss what is planned and to plan what is dismissed; pages move onto a proposal and
back, so rollups never change. Checked: API tests (accept twice, 409 through the other door, 422s, dismiss/restore round trip, rollups
unchanged, re-proposing adds nothing), 8 frontend tests, and the flow in the browser (accept → Action plan row → remove; dismiss → Undo / Restore).

Note: a proposal's KPI tiles use each site's main page (unfiltered first), so a proposal whose biggest pages are filter variants can show
less traffic in the tiles than in its card (e.g. Infant Car Seat Bases: 69 a month in the card, its unfiltered page 1).

**Plan buttons everywhere (same day).** Following the boards, every Category row, every page-level row and every Subcategory
header now has "+ Add" / "Add to action plan" (`NodePlanButton`), not only content gaps and proposals; All categories already did.
The Overview, the landing page, says "Site data isn't loaded yet" with links to Categories and the Action plan instead of an error.


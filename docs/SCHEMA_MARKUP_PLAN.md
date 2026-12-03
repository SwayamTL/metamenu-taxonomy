# Schema markup plan (Baby): CollectionPage, ItemList, FAQPage, BreadcrumbList

Status (2026-12-03): **presence is built**, generating the markup is not. Revision `0007` (`pages.scrape_status`, `pages.jsonld_types`), the `raw_scrape` loader, `GET /projects/{id}/subcategories/{subcategory_id}/schema` (`app/routers/schema_markup.py`) and the Subcategory audit tab's Schema markup card, Structured data and FAQ section rows. Not built: `page_contents`, `schema_markups` and everything that writes JSON-LD (§2–§6 below).

Correction to §1: Target's `ok_no_jsonld` status means the scraper got a shell that doesn't render JSON-LD, so "no types" there means *not read*, not *none*. Only 734 Target pages were read; the endpoint infers the rest from the site's fully loaded pages of the same kind (28 unfiltered ones: all BreadcrumbList, none of the other three).

Original plan: Goal: the Subcategory screen's "Page audit and schema" tab
(`design/apps/web/src/pages/subcategory/AuditTab.tsx`, today fed by `mocks/audit.ts`) shows, for every subcategory and
sub-subcategory, **which of the 4 types Target's and Walmart's pages carry**, and a **ready-to-paste JSON-LD block for
Target's page**, built from the raw scrape in `categorization/New Data (Baby Category)/raw_scraped_data/`.

---

## 1. What the raw scrape gives us

Four files, one row per URL, written by `Scraping/parser.py`:

| File | Rows | Notes |
|---|---|---|
| `results_target.jsonl` | 13,187 (13,182 URLs, 5 dupes) | first pass |
| `results_target_resume_20261203.jsonl` | 777 | re-fetch of 777 URLs that failed / had no content / no grid in the first pass; **wins** over the first pass |
| `results_walmart.jsonl` | 15,139 | first pass |
| `results_walmart_resume_20261203.jsonl` | 3,200 | 651 re-fetches (failed, Spanish) + 2,549 new URLs. Union = 17,688 = every Walmart URL in `pages` |

Fields: `url, site, url_slug, page_lang, meta_title, meta_description, h1, canonical_url, jsonld_types, breadcrumb,
active_filters, child_collections, product_titles, products_on_page, grid_tcins (Target only), total_results, status,
attempts, billed_requests, error`.

**The key fact: `jsonld_types` lists which types a page has, not the JSON-LD itself.** So the scrape tells us *presence*
(both sites) and gives us the *ingredients* to build Target's markup, but not Walmart's FAQ questions.

Presence on each node's main page (nodes with an unfiltered page labelled with them; 382 non-root nodes incl. 15 proposals):

| | Main page scraped | CollectionPage | ItemList | FAQPage | BreadcrumbList |
|---|---|---|---|---|---|
| **Target** (`subcategories.url`) | 178 of 382 | 0 | 0 | 0 | 17 |
| **Walmart** (best unfiltered page) | 283 of 382 | 281 | 281 | **264** | 281 |

Site-wide: Target has JSON-LD on 618 + 115 pages and it is always `WebPage + BreadcrumbList`; Walmart has
`CollectionPage + ItemList` on ~16.5K pages, `FAQPage` on 1,871 (mostly the main category pages, as above).
That is a clean pitch: "Walmart marks up 99% of its Baby category pages, Target none".

What each type can be built from:

| Type | Built from (Target page) | Gaps |
|---|---|---|
| **CollectionPage** | `h1` → `name`, `canonical_url` → `url`/`@id`, `meta_description` → `description`, `page_lang` → `inLanguage`, links to the ItemList (`mainEntity`) and BreadcrumbList (`breadcrumb`) by `@id`; `isPartOf` Target's WebSite | none (178/178 have title, description, h1, canonical) |
| **ItemList** | `grid_tcins` → `https://www.target.com/p/-/A-{tcin}`, `product_titles` → `name`, grid order → `position`; `products_on_page` items (median 24) | titles are `" | "`-joined and 417 of 12,053 pages split wrong (a title contains `|`): keep the ids, drop the names there. The list is a **snapshot**: the deliverable is the pattern plus today's example; Target's template must render it from the live grid |
| **BreadcrumbList** | `breadcrumb` ("Target > Baby > Nursing & Feeding > Pacifiers"): `Target` → `https://www.target.com/`, each crumb's URL = the unfiltered Target page whose own breadcrumb is that prefix (resolves 437 of 478 intermediate crumbs), else the taxonomy node's `subcategories.url` by name, else the crumb has no `item` and a warning. The last crumb (the page itself) has no `item` | 41 crumbs need the fallback |
| **FAQPage** | **not in the scrape.** Generated: an LLM writes 4–6 Q&A per node from the node's name and path, its facets that earn traffic (sizes, brands, age stages: `page_facets` + page-rows topics), product titles, SEMrush `top_keyword`s with informational intent; later also Walmart's own questions (see §8) as a hint, never copied | needs review before anyone ships it |

Nodes without a Target page (204: content gaps, proposals, nodes Target only has filter variants for) get a **template
for the new page**: CollectionPage from the node's display name and a placeholder URL, BreadcrumbList from the
taxonomy path using the ancestors' `subcategories.url`, ItemList with `[PRODUCT URL]` placeholders, FAQPage generated
as above. That pairs with the content-gap / proposal "Create a category page" recommendation.

## 2. Mechanism

```
raw_scraped_data/*.jsonl ──① raw_scrape loader──► page_contents (per site, raw)
                                                       │
subcategories.url, pages, page_facets, page_stats ─────┤
                                                       ▼
                                     ② build_schema job (deterministic: CollectionPage, ItemList, BreadcrumbList)
                                     ③ generate_faqs job (LLM: FAQPage drafts)
                                                       │
                                                       ▼
                                             schema_markups (per taxonomy, AI/calculated + human edits)
                                                       │
           ④ GET …/subcategories/{id}/schema  ◄── presence (page_contents.jsonld_types, live) + markup + priority
           ⑤ PUT / PATCH (human edit, approve)          rules job: page_fix recommendations "Add schema"
```

1. **Load (raw).** `python -m app.loaders.raw_scrape <files…>` reads all four files in order; a later file's row wins
   unless it is `failed` and the earlier one isn't; duplicate URLs collapse. Whole-file check first, writes nothing on a bad
   row, re-runnable, like every loader. URLs not in `pages` are reported and skipped (the `semrush_pages` loader owns
   `pages`). It also fills the `pages` columns the Baby load left NULL: `meta_description`, `canonical_url`,
   `is_self_canonical`, `fetch_status`, `fetch_error`.
2. **Build (deterministic).** `python -m app.jobs.build_schema [--node CODE]` — for every node of every project's
   tree: pick the client page (`subcategories.url`'s page) and build the three types with pure functions in
   `app/schema_markup.py` (no database access there, so they are unit-tested on plain dicts). Writes
   `schema_markups` rows with `source = 'rule'`. Each row stores the `input_hash` of what it was built from; a row
   whose inputs didn't change is left alone, so re-running is cheap and timestamps stay meaningful.
3. **Generate FAQs (LLM).** `python -m app.jobs.generate_faqs [--node CODE] [--limit N]` — one Claude call per node
   (structured output: `[{question, answer}]`), `source = 'ai'`, `status = 'draft'`. Skips nodes whose `input_hash`
   didn't change. ~380 calls for Baby. Kept separate from ② so the free, deterministic part never waits on an API key.
4. **Serve.** Presence is **never stored**: it is read live from `page_contents.jsonld_types` of the client's page and
   of each competitor's best page for the node, so a re-scrape updates every screen.
5. **Human edits** go in their own row (`source = 'human'`) and are never overwritten by ② or ③; the API shows
   human > ai/rule, like `current_recommendations` does for recommendations.

The **combined block** Target pastes is one `<script type="application/ld+json">` with an `@graph` of the four
nodes linked by `@id` (`{url}#collection`, `#itemlist`, `#breadcrumb`, `#faq`); the API also returns each type alone,
because the screen shows one row per type.

## 3. Tables (revision `0007_schema_markup`)

**`page_contents`** (per site, raw; 1:1 with `pages`, replaced on reload). Kept out of `pages` because it is a scrape
snapshot with bulky lists. Lists are `text[]`: display-only, never joined on (same rule as `pages.h1`).

| Column | Type | From |
|---|---|---|
| `page_id` | PK, FK `pages` ON DELETE CASCADE | |
| `scrape_status` | text, CHECK ok / ok_no_jsonld / ok_lang_es-US / no_page_content / no_grid / failed | `status` |
| `page_lang` | text | |
| `jsonld_types` | `text[]` | split on `|`, de-duplicated |
| `active_filters` | text | ("Brand: WONDERFOLD") |
| `child_collections` | `text[]` | names only today (§8) |
| `product_ids` | `text[]` | `grid_tcins` (Target); empty for Walmart today |
| `product_titles` | `text[]` | empty when the count doesn't match `product_ids` |
| `scraped_at` | date | the file's date (resume suffix or the file's mtime), passed on the command line |
| `source_file` | text | |

`pages.has_jsonld` stays for now but is superseded (it says "ok" for Target pages that only have BreadcrumbList).

**`schema_markups`** (per taxonomy; AI/calculated + user):

| Column | Type | Notes |
|---|---|---|
| `id` | identity | |
| `subcategory_id` | FK `subcategories` ON DELETE CASCADE | the client's node |
| `schema_type` | text, CHECK CollectionPage / ItemList / FAQPage / BreadcrumbList | |
| `page_id` | FK `pages`, NULL | the client page it was built for; NULL = template for a new page |
| `jsonld` | JSONB NOT NULL | one object, `@context` included |
| `source` | text, CHECK rule / ai / human | |
| `status` | text, CHECK draft / approved / rejected | rule rows start `approved` (built from the page's own content); ai rows `draft`; human sets |
| `generator` | text | `schema-v1`, `faq-claude-<model>`; NULL for human |
| `input_hash` | text | NULL for human |
| `warnings` | `text[]` | "2 crumbs without a URL", "product names dropped", "new page: URL is a placeholder" |
| `created_at`, `updated_at` | timestamptz | trigger keeps `updated_at`, like `plan_items` |

UNIQUE `(subcategory_id, schema_type, source)`. Trigger: the subcategory must be on a client site (the
`check_plan_item` pattern); a human row needs `generator IS NULL` (CHECK). The edit history is not kept (MVP; add a
`schema_markup_versions` table if the team wants it).

View **`current_schema_markups`**: per `(subcategory_id, schema_type)` the human row if one exists and isn't
`rejected`, else the ai/rule row; adds `is_stale` = the node's client page changed since the row was built
(`page_id IS DISTINCT FROM` the page of `subcategories.url`).

## 4. Status and priority (derived, per project)

Per node and type, for the client and each competitor: `present` / `missing` / `unknown` (no page, or the scrape
failed / was Spanish). The client's page = the node's `subcategories.url`; a competitor's = its best unfiltered
English page primarily labelled with the node (the same choice as the node's own row in `page-rows`).

| Priority | When |
|---|---|
| **High** | missing on the client and present on a competitor's page for the node (CollectionPage, ItemList, BreadcrumbList) |
| **Medium** | FAQPage missing where a competitor has it. Google has shown FAQ rich results only for well-known government and health sites since 2023, so the win is answer engines and on-page FAQ content, not a SERP feature; say so in the "What it does" text |
| **Low** | missing on every site |
| — | present on the client |

The card header's "1 of 4 recommended types present" is the count of `present` for the client.
The Content elements table's "Structured data" row reads the same numbers (present = 4/4, partial = 1–3, missing = 0),
and "FAQ section" can read Walmart's FAQPage presence (an FAQ block on the page) until the page audit crawl lands.

## 5. Endpoints

All project-scoped, like the rest (`app/routers/schema_markup.py`).

**`GET /projects/{id}/subcategories/{subcategory_id}/schema`** — the tab.
```jsonc
{
  "subcategory_id": 123, "client_page": {"page_id": 9, "url": "https://www.target.com/c/pacifiers-…/-/N-5xthg"} /* or null = new page */,
  "present_count": 0, "recommended_count": 4,
  "types": [
    {
      "name": "CollectionPage", "purpose": "Defines the page as a category page", "priority": "High",
      "sites": [ {"site": "target.com", "role": "client", "status": "missing", "page_url": "…"},
                 {"site": "walmart.com", "role": "competitor", "status": "present", "page_url": "…"} ],
      "markup": {"id": 77, "source": "rule", "status": "approved", "is_stale": false, "warnings": [],
                 "jsonld": {…}, "updated_at": "…"}          // null when not built yet
    }
    // ItemList, FAQPage, BreadcrumbList
  ],
  "graph": {"@context": "https://schema.org", "@graph": [ … ]}   // approved + draft rows, for the "Copy all" button
}
```
`name / purpose / priority / status(client) / code` are exactly the fields `SchemaType` in `mocks/audit.ts` has, so the
tab swaps the mock for this with no layout change.

**`GET /projects/{id}/schema-coverage`** — one row per node: client page, `present_count`, per type the client's and
the best competitor's status. Feeds a "Schema" column on the Category table and the full Audit page, and checks
(`tests/test_api.py`: Target 0 CollectionPage, Walmart 281…).

**`PUT /projects/{id}/subcategories/{subcategory_id}/schema/{type}`** body `{jsonld, status}` — saves or replaces the
human row (validated: an object, `@type` = the path's type, required properties per type, JSON-serialisable under 64 KB → 422 otherwise).

**`PATCH /schema-markups/{markup_id}`** body `{status}` — approve / reject a rule or AI row (e.g. accept a generated FAQ).

**`DELETE /schema-markups/{markup_id}`** — human rows only: drop the edit, fall back to the generated row.

**`POST /projects/{id}/subcategories/{subcategory_id}/schema/regenerate`** body `{types?: [...]}` — re-run ② (and ③ for
FAQPage) for one node, synchronously; 503 when FAQPage is asked for and no API key is configured.

**Action plan.** "Add schema" in the Content elements row and on each missing type creates a `page_fix` plan item
(existing endpoint, `proposed_name` = "Add ItemList schema", `page_id` = the client page, evidence "Walmart's page has
it"), so nothing new in `plan_items`. Optionally the rules job writes one `page_fix` recommendation per node with High
gaps (rec_type `page_fix` already exists), which makes them show in the Action plan's suggestions too.

## 6. Frontend

- `api/` hook `useSchema(subcategoryId)`; `AuditTab.tsx` drops `schemaTypes` from the mock, keeps the Content
  elements mock (still sample) except the Structured data row.
- Each row expands to the code (`primitives/Code.tsx` exists) with Copy, the source/status pill (Generated · Draft for
  FAQs), warnings, and Edit (textarea → PUT) / Approve. A "Copy all as one block" button copies `graph`.
- A Walmart column ("Walmart has it") next to the client's status, which the board's table can take as a 5th column.
- No Target page: the card says "Template for the new page" and links to the content-gap recommendation.
- The Callout "Sample data" goes away for the schema card only.

## 7. Order of work

1. Revision `0007`: `page_contents`, `schema_markups`, the view, triggers; `alembic check` clean.
2. `raw_scrape` loader + tests (resume precedence, dupes, title/id mismatch, unknown URLs). Load both sites.
3. `app/schema_markup.py` builders + unit tests on fixtures (one Target node page, one gap node, a crumb that doesn't
   resolve); validate output with a JSON-LD/schema.org check in tests (shape and required props).
4. `build_schema` job; spot-check 5 nodes in Google's Rich Results Test by hand.
5. Read endpoints + `test_api.py` counts; then the frontend tab.
6. Write endpoints (PUT / PATCH / DELETE / regenerate) and plan-item wiring.
7. `generate_faqs` job (needs the model choice and an API key), review UI.
8. Update `AGENTS.md`, `docs/DESIGN.md`, `README.md` (load order: … → `mappings` → **`raw_scrape`** → seed → rules → **`build_schema`**).

## 8. Small scraper changes for the next scrape (`Scraping/parser.py`)

`_jsonld_types` already walks every `application/ld+json` block; keeping the blocks costs nothing:
- store the **JSON-LD blocks themselves** (`jsonld` list) → Walmart's real FAQ questions (as hints for ③) and Target's
  existing BreadcrumbList, compared instead of guessed;
- keep **child collection URLs** (`_wm_children` drops them) → CollectionPage `hasPart` and internal-link checks;
- keep **Walmart item ids** (`usItemId`) like Target's tcins → Walmart's ItemList comparable item by item.
Only the ~300 node main pages need re-fetching for this (a few hundred billed requests).

## 9. Open decisions

1. **FAQ generation:** LLM drafts reviewed by the team (proposed), or only manual FAQs? Which model and who reviews?
2. **Rule rows start `approved`?** Proposed yes (they restate the page's own content); alternatively everything starts `draft`.
3. **Product carousel:** should ItemList items be full `Product` objects (price, rating, image) for Google's product
   carousel? Needs price/rating/image in the scrape, which we don't have today.
4. **Category level (the 29 L1 nodes):** the same endpoint works for them; does the Category screen get the card too?
5. Re-scrape for §8 now, or after the first version ships on today's data?

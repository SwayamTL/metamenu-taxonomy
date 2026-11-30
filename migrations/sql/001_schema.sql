-- =====================================================================
-- Metamenu MVP schema — step 1: the raw layer (sites, pages, page_stats)
-- Run:  psql -d metamenu -f schema.sql
-- Safe to re-run: it drops and recreates these three tables.
-- =====================================================================

DROP TABLE IF EXISTS page_stats;
DROP TABLE IF EXISTS pages;
DROP TABLE IF EXISTS sites;


-- ---------------------------------------------------------------------
-- sites: one row per retailer (target.com, bestbuy.com, ...)
-- Exists on its own, so projects and pages can both point at it.
-- ---------------------------------------------------------------------
CREATE TABLE sites (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- surrogate key
  domain_name  TEXT NOT NULL UNIQUE,                             -- 'bestbuy.com'
  name         TEXT NOT NULL,                                    -- 'Best Buy'
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ---------------------------------------------------------------------
-- pages: one row per URL. Things that describe the page itself.
-- Source: the page_url / fetch / page_content / taxonomy parts of the JSONL.
-- ---------------------------------------------------------------------
CREATE TABLE pages (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id            BIGINT NOT NULL REFERENCES sites(id),   -- which retailer owns this page

  url                TEXT NOT NULL UNIQUE,   -- page_url: our natural key, enforced unique but not the PK
  final_url          TEXT,                   -- after redirects; 12 Target final_urls are shared by 2+ page_urls
  external_id        TEXT,                   -- retailer's own id: Best Buy subcategory_id / Target target_subcategory_id

  -- fetch: did the crawl work?
  fetch_status       TEXT NOT NULL CHECK (fetch_status IN ('ok', 'failed')),
  http_status        INTEGER,
  fetch_error        TEXT,
  fetched_at         TIMESTAMPTZ,

  -- page_content: what the mapper (LLM) and the audit read
  meta_title         TEXT,
  meta_description   TEXT,
  meta_keywords      TEXT,
  h1                 TEXT[] NOT NULL DEFAULT '{}',   -- lists are fine: display/LLM input only, never linked to other rows
  h2                 TEXT[] NOT NULL DEFAULT '{}',
  canonical_url      TEXT,
  is_self_canonical  BOOLEAN,
  robots_meta        TEXT,
  is_noindex         BOOLEAN,

  -- taxonomy
  breadcrumb         TEXT[] NOT NULL DEFAULT '{}',
  depth              INTEGER GENERATED ALWAYS AS (cardinality(breadcrumb)) STORED,
                     -- computed by Postgres from breadcrumb, so the two can never disagree

  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "All pages of site X" is the most common filter -> index the foreign key.
-- (Postgres indexes PRIMARY KEY and UNIQUE columns automatically, but NOT foreign keys.)
CREATE INDEX idx_pages_site_id ON pages(site_id);


-- ---------------------------------------------------------------------
-- page_stats: one row per page PER SNAPSHOT DATE. Numbers that change.
-- Source: the search_performance part of the JSONL (DataForSEO estimates).
-- Separate table so next month's import adds rows instead of overwriting.
-- ---------------------------------------------------------------------
CREATE TABLE page_stats (
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_id                 BIGINT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
                          -- CASCADE: delete a page and its stats go with it (stats mean nothing alone)
  as_of                   DATE NOT NULL,     -- which snapshot these numbers belong to
  source                  TEXT NOT NULL,     -- 'DataForSEO Labs relevant_pages (estimate, US Google)'

  ranks_in_google         BOOLEAN NOT NULL,
  est_monthly_traffic     INTEGER NOT NULL CHECK (est_monthly_traffic >= 0),
  ranking_keywords_count  INTEGER NOT NULL CHECK (ranking_keywords_count >= 0),

  -- histogram: HOW MANY keywords rank in each position range (counts, not ranks)
  pos_1                   INTEGER NOT NULL DEFAULT 0,
  pos_2_3                 INTEGER NOT NULL DEFAULT 0,
  pos_4_10                INTEGER NOT NULL DEFAULT 0,
  pos_11_100              INTEGER NOT NULL DEFAULT 0,

  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (page_id, as_of)   -- one snapshot per page per date (this also indexes page_id)
);

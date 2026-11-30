-- 010: keywords, their monthly stats, which subcategory they belong to, and where each site ranks.
-- Source: DataForSEO (Labs for volume, SERP API for positions), keyword-first, seeded per subcategory.
-- MVP decisions:
--   * a ranking belongs to a SITE, not a page (Google hides the real URL, and no screen needs the page)
--   * no source / is_primary on the subcategory link: it's AI-mapped, human-reviewed, and that's enough

-- One row per search term.
CREATE TABLE IF NOT EXISTS keywords (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  keyword     TEXT NOT NULL UNIQUE CHECK (keyword = lower(btrim(keyword)) AND keyword <> ''),
  brand       TEXT,                          -- 'instant pot' etc.; NULL for generic terms
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per keyword per date we checked it. Volume changes monthly, so it gets a date (like page_stats).
-- A row here also means "we ran the SERP check on this date": that's what makes a MISSING ranking
-- mean "not in the top 50" instead of "never checked".
CREATE TABLE IF NOT EXISTS keyword_stats (
  keyword_id     BIGINT NOT NULL REFERENCES keywords(id) ON DELETE CASCADE,
  as_of          DATE NOT NULL,
  search_volume  INTEGER CHECK (search_volume > 0),    -- monthly avg, Google US. NULL = no data (export writes 0)
  serp_features  TEXT[] NOT NULL DEFAULT '{}',          -- {ai_overview, popular_products, ...}
  PRIMARY KEY (keyword_id, as_of)
);

-- Many-to-many: 'pour over coffee maker' belongs to Drip AND Pour Over Coffee Makers.
CREATE TABLE IF NOT EXISTS keyword_subcategories (
  keyword_id   BIGINT NOT NULL REFERENCES keywords(id) ON DELETE CASCADE,
  subcategory_id  BIGINT NOT NULL REFERENCES subcategories(id),
  PRIMARY KEY (keyword_id, subcategory_id)          -- serves "subcategories for keyword X"
);
CREATE INDEX IF NOT EXISTS idx_keyword_subcategories_subcategory ON keyword_subcategories(subcategory_id);  -- "keywords for subcategory X"

-- Each site's BEST organic result for a keyword on a date. No row = not in the top 50.
CREATE TABLE IF NOT EXISTS rankings (
  keyword_id        BIGINT NOT NULL,
  site_id           BIGINT NOT NULL REFERENCES sites(id),
  as_of             DATE NOT NULL,
  position          SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 100),  -- organic rank (rank_group)
  page_type         TEXT CHECK (page_type IN ('category', 'landing', 'search', 'product', 'content')),
  display_url       TEXT,        -- matched crawl URL if the team matched it, else Google's breadcrumb
  title             TEXT,
  results_in_top50  SMALLINT NOT NULL CHECK (results_in_top50 >= 1),  -- how many of this site's pages showed up
  PRIMARY KEY (keyword_id, site_id, as_of),
  -- you can only have a ranking for a keyword+date we actually checked
  FOREIGN KEY (keyword_id, as_of) REFERENCES keyword_stats(keyword_id, as_of) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rankings_site ON rankings(site_id, as_of);

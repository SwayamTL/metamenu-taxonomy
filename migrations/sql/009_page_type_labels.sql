-- =====================================================================
-- Migration 009: page_type_labels — what KIND of page it is (not what it's about)
--   topic     -> page_subcategories  ("JennAir Refrigerators" is about Refrigerators)
--   page type -> this table          ("JennAir Refrigerators" is a brand page)
-- A page-level fact (true whatever the page is mapped to), from more than one source,
-- so: one row per (page, source), same pattern as page_subcategories.
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS page_type_labels (
  page_id     BIGINT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN ('golden', 'ai', 'human')),

  -- Two independent flags, not one "type" column: 7 golden pages are BOTH
  -- (e.g. "Whirlpool Freezers & Ice Makers" is a brand page AND a hub).
  is_brand    BOOLEAN NOT NULL,   -- page is about one brand ("Name Brands > Ninja > Ninja Air Fryers")
  is_hub      BOOLEAN NOT NULL,   -- as defined by the golden labelling guidelines. NOT simply
                                  -- "has several subcategories": Target's "Coffee & Espresso Makers"
                                  -- has 10 golden labels but hub = false. Jev must learn the same definition.

  confidence  NUMERIC(4,3) CHECK (confidence BETWEEN 0 AND 1),   -- ai only
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  PRIMARY KEY (page_id, source),
  CONSTRAINT ptl_ai_has_confidence CHECK (source <> 'ai' OR confidence IS NOT NULL)
);

COMMIT;

-- Not covered yet (golden has no flag for it): promo / deal pages like
-- "Electronics > Back To School" or "Best Buy Top Deals". Add an is_promo flag
-- when the team's labels include one.

-- =====================================================================
-- Migration 003: page_subcategories — which pages belong to which subcategories
-- Many-to-many join table: one row = one page <-> one subcategory, from one source.
-- Run after 002:  psql "$DATABASE_URL" -f 003_page_subcategories.sql
-- =====================================================================

CREATE TABLE IF NOT EXISTS page_subcategories (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_id      BIGINT NOT NULL REFERENCES pages(id)      ON DELETE CASCADE,
               -- page gone -> its labels mean nothing, delete them too
  subcategory_id  BIGINT NOT NULL REFERENCES subcategories(id),
               -- no CASCADE: deleting a subcategory that still has labels is blocked (protects labels)

  grade        SMALLINT NOT NULL CHECK (grade BETWEEN 1 AND 3),
               -- 3 = exact fit, 2 = close, 1 = loose/related
  is_primary   BOOLEAN NOT NULL DEFAULT false,
               -- the page's main subcategory; used to count each page's traffic once
  source       TEXT NOT NULL CHECK (source IN ('golden', 'ai', 'human')),
               -- golden = hand-labelled test set, ai = mapper output, human = user correction in the UI

  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (page_id, subcategory_id, source)
               -- the same label can't be stored twice by the same source.
               -- Its index (page_id first) also serves "subcategories of this page".
);

-- The other direction, "all pages in this subcategory", needs its own index:
-- the UNIQUE index above starts with page_id, so it can't help when filtering by subcategory_id.
CREATE INDEX IF NOT EXISTS idx_page_subcategories_subcategory_id ON page_subcategories(subcategory_id);

-- A page can have at most ONE primary subcategory per source.
-- Partial unique index: uniqueness only applies to rows WHERE is_primary is true.
CREATE UNIQUE INDEX IF NOT EXISTS uq_page_subcategories_one_primary
  ON page_subcategories(page_id, source) WHERE is_primary;

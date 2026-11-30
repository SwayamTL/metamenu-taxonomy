-- =====================================================================
-- Migration 002: subcategories — Target's subcategory tree (the "spine")
-- Run after schema.sql:  psql "$DATABASE_URL" -f 002_subcategories.sql
-- Adds a table; never touches sites / pages / page_stats.
-- =====================================================================

CREATE TABLE IF NOT EXISTS subcategories (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id   BIGINT REFERENCES subcategories(id),
              -- NULL = root (no parent). No ON DELETE on purpose:
              -- Postgres blocks deleting a node that still has children.
  name        TEXT NOT NULL,     -- exactly as in the source CSV; never reformatted
                                 -- (golden labels must match it character for character)
  url         TEXT UNIQUE,       -- only nodes with their own page have one (today: the root)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE NULLS NOT DISTINCT (parent_id, name)
              -- unique among siblings; NULLS NOT DISTINCT so two roots can't share a name.
              -- Its index also serves "children of X" lookups (parent_id is the first column).
);

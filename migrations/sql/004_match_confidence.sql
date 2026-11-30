-- =====================================================================
-- Migration 004: let page_subcategories hold AI labels as well as golden ones
--   golden rows: grade 1-3, no confidence   (humans grade how well a page fits)
--   ai rows:     confidence 0-1, no grade   (the model says how sure it is)
-- We ALTER instead of editing 003 because 003 has already run and holds data.
-- Rule: once a migration has run anywhere that matters, never edit it, add a new one.
-- =====================================================================

ALTER TABLE page_subcategories
  ALTER COLUMN grade DROP NOT NULL,

  ADD COLUMN IF NOT EXISTS confidence NUMERIC(4,3)
    CHECK (confidence BETWEEN 0 AND 1),

  -- Loosening grade must not let bad golden data in: each source must carry its own signal.
  ADD CONSTRAINT page_subcategories_golden_has_grade    CHECK (source <> 'golden' OR grade IS NOT NULL),
  ADD CONSTRAINT page_subcategories_ai_has_confidence   CHECK (source <> 'ai'     OR confidence IS NOT NULL);

-- Thresholds (e.g. "count only confidence >= 0.5") are NOT stored: apply them in queries,
-- e.g.  CASE WHEN confidence >= 0.85 THEN 'high' WHEN confidence >= 0.60 THEN 'medium' ELSE 'low' END

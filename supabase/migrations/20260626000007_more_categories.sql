-- Broaden the target image pool beyond landscapes.
--
-- `target_category` organizes the HIDDEN target pool and drives decoy orthogonality
-- in session/begin (pick decoys from distinct categories). It is NOT the viewer's
-- CRV ideogram gestalt vocabulary — that stays the canonical six in the capture UI.
-- These six additions just let the pool hold people, interiors, objects, events,
-- close-ups and aerial/cosmic scenes instead of only outdoor landscapes.
--
-- ADD VALUE IF NOT EXISTS is idempotent; enum values cannot be dropped, so this is
-- intentionally append-only.
--
-- (Restored to the repo from the production migration history on 2026-12-22: it was
-- applied to production but never committed.)

ALTER TYPE target_category ADD VALUE IF NOT EXISTS 'people';
ALTER TYPE target_category ADD VALUE IF NOT EXISTS 'interior';
ALTER TYPE target_category ADD VALUE IF NOT EXISTS 'object';
ALTER TYPE target_category ADD VALUE IF NOT EXISTS 'experience';
ALTER TYPE target_category ADD VALUE IF NOT EXISTS 'micro';
ALTER TYPE target_category ADD VALUE IF NOT EXISTS 'macro';

-- =========================================================================
-- Migration: 20261228000001_household_look
-- Two looks (decided by Matt 2026-12-28): his and Sara's household keeps
-- "For My Wife"; every other household gets "Recipe Rhythm".
-- Undo: rollback_20261228000001.sql
-- =========================================================================
--
-- Mental model: a coat-check tag. Each household carries a tag that says which
-- look it gets. What a look contains (name, logo, the letter) lives in the app,
-- in src/lib/looks.js; the database only stores the tag.
--
-- New households get 'recipe-rhythm' by default, so the sign-up trigger needs
-- no change. Members can read the tag through the existing households rule;
-- the app has no way to change it (households has no write rules).
--
-- Idempotent: re-running changes nothing.

ALTER TABLE public.households
  ADD COLUMN IF NOT EXISTS look text NOT NULL DEFAULT 'recipe-rhythm';

ALTER TABLE public.households DROP CONSTRAINT IF EXISTS households_look_valid;
ALTER TABLE public.households ADD CONSTRAINT households_look_valid
  CHECK (look IN ('recipe-rhythm', 'for-my-wife'));

-- Matt and Sara's household. The name was set by 20261101000001 and the app
-- has no way to change it.
UPDATE public.households SET look = 'for-my-wife'
WHERE name = 'Our kitchen' AND look <> 'for-my-wife';

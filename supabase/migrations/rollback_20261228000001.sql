-- =========================================================================
-- Rollback: 20261228000001_household_look
-- Loses only which look each household gets. The deployed app keeps working:
-- phones that already know their look keep it, any other shows Recipe Rhythm.
-- =========================================================================
BEGIN;
ALTER TABLE public.households DROP CONSTRAINT IF EXISTS households_look_valid;
ALTER TABLE public.households DROP COLUMN IF EXISTS look;
COMMIT;

-- Expect one row: false.
SELECT EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'households'
                  AND column_name = 'look') AS look_left;

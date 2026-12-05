-- =========================================================================
-- Rollback: 20261205000001_week_ready (partner ready indicator)
-- Puts the database back exactly as it was before the migration.
--
-- Loses only who said "done" each week and the change notes — no meals.
-- The Realtime publication already existed (empty) on prod and preview on
-- 2026-12-05, so the rollback takes the five tables back out of it and
-- leaves the publication itself.
-- =========================================================================
BEGIN;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['planned_meals', 'cook_nights', 'week_confirmations', 'week_ready', 'week_changes'] LOOP
    IF EXISTS (SELECT 1 FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS planned_meals_week_change_before ON public.planned_meals;
DROP TRIGGER IF EXISTS planned_meals_week_change_after ON public.planned_meals;
DROP TABLE IF EXISTS public.week_changes;
DROP TABLE IF EXISTS public.week_ready;      -- its triggers and rules go with it
DROP FUNCTION IF EXISTS public.rr_week_change_before();
DROP FUNCTION IF EXISTS public.rr_week_change_after();
DROP FUNCTION IF EXISTS public.rr_week_ready_reset_notes();
DROP FUNCTION IF EXISTS public.rr_note_days(text, public.planned_meals, public.planned_meals);
DROP FUNCTION IF EXISTS public.rr_day_meals(uuid, date);
DROP FUNCTION IF EXISTS public.rr_week_start(date);

COMMIT;

-- Expect one row: all false / 0.
SELECT to_regclass('public.week_ready') IS NOT NULL   AS week_ready_left,
       to_regclass('public.week_changes') IS NOT NULL AS week_changes_left,
       EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
                 AND proname IN ('rr_week_change_before', 'rr_week_change_after', 'rr_week_ready_reset_notes',
                                 'rr_note_days', 'rr_day_meals', 'rr_week_start')) AS functions_left,
       (SELECT count(*) FROM pg_publication_tables WHERE pubname = 'supabase_realtime') AS realtime_tables_left;

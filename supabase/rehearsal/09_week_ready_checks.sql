-- =========================================================================
-- Rehearsal — partner ready indicator (week_ready + week_changes). PREVIEW ONLY: uses the fake
-- accounts from 01_seed_fake_accounts.sql and refuses to run anywhere else.
-- Run after 20261205000001_week_ready.sql.
--
-- Every scenario runs in its own sub-transaction that is always undone, so
-- this leaves no data behind. Then ONE SELECT: expected vs actual per scenario.
--   A. Who can sign "done" for a week, and who sees it.
--   B. Change notes: written only after "done", only for list-relevant changes.
--   C. "Not done yet" clears notes; nobody can write a note by hand.
-- =========================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE email NOT LIKE '%@example.test') THEN
    RAISE EXCEPTION 'Refusing: this project has real accounts. Rehearsal scripts are for the preview project only.';
  END IF;
END $$;

-- Same helpers as 05_week_days_checks.sql.
CREATE OR REPLACE FUNCTION pg_temp.rr_scenario(p_uid uuid, p_steps text[], p_probe text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE s text; v text;
BEGIN
  BEGIN
    FOREACH s IN ARRAY p_steps LOOP
      IF left(s, 1) = '@' THEN
        PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
        SET LOCAL ROLE authenticated;
        BEGIN
          EXECUTE substr(s, 2);
        EXCEPTION WHEN OTHERS THEN
          RESET ROLE;
          RAISE EXCEPTION 'rr_denied:%', SQLERRM;
        END;
        RESET ROLE;
      ELSE
        EXECUTE s;
      END IF;
    END LOOP;
    EXECUTE p_probe INTO v;
    RAISE EXCEPTION 'rr_result:%', coalesce(v, 'null');      -- always undo
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    IF SQLERRM LIKE 'rr_result:%' THEN RETURN substr(SQLERRM, 11); END IF;
    IF SQLERRM LIKE 'rr_denied:%' THEN RETURN 'denied'; END IF;
    RETURN 'error: ' || SQLERRM;
  END;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.rr_seen_by(p_uid uuid, p_sql text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  EXECUTE p_sql INTO v;
  RESET ROLE;
  RETURN v;
END $$;

WITH ids AS (
  SELECT 'a0000000-0000-4000-8000-000000000001'::uuid AS her,
         'a0000000-0000-4000-8000-000000000002'::uuid AS matt,
         'a0000000-0000-4000-8000-000000000003'::uuid AS other,
         (SELECT household_id FROM household_members WHERE user_id = 'a0000000-0000-4000-8000-000000000001') AS home,
         (current_date + 7 - extract(dow FROM current_date)::int) AS sun
),
d AS (
  SELECT ids.*, sun + 4 AS thu, sun + 5 AS fri,
         -- setup: a meal on Thu (Matt's), added by an admin (no note)
         format('INSERT INTO public.planned_meals (household_id, planned_on, name, position, user_id) VALUES (%L, %L, ''Shrimp fried rice'', 0, %L)', home, sun + 4, matt) AS thu_meal,
         format('INSERT INTO public.week_ready (household_id, starts_on, user_id) VALUES (%L, %L, %L)', home, sun, matt) AS matt_done,
         format('SELECT coalesce(string_agg(coalesce(before_meals, ''-'') || '' -> '' || coalesce(after_meals, ''-''), '' | '' ORDER BY planned_on), ''none'') FROM public.week_changes WHERE household_id = %L AND starts_on = %L', home, sun) AS notes
  FROM ids
),
attempts(ord, attempt, expected, actual) AS (
  -- A. The sign-in sheet
  SELECT 10, 'Matt says done → she sees it', '1',
         pg_temp.rr_scenario(matt, ARRAY[
             format('@INSERT INTO public.week_ready (starts_on, user_id) VALUES (%L, %L)', sun, matt)],
           format('SELECT pg_temp.rr_seen_by(%L, %L)', her,
             format('SELECT count(*)::text FROM public.week_ready WHERE starts_on = %L AND user_id = %L', sun, matt))) FROM d
  UNION ALL SELECT 11, 'Matt can''t sign done for her', 'denied',
         pg_temp.rr_scenario(matt, ARRAY[
             format('@INSERT INTO public.week_ready (starts_on, user_id) VALUES (%L, %L)', sun, her)], 'SELECT ''saved''') FROM d
  UNION ALL SELECT 12, 'an outsider can''t sign in her household', 'denied',
         pg_temp.rr_scenario(other, ARRAY[
             format('@INSERT INTO public.week_ready (household_id, starts_on, user_id) VALUES (%L, %L, %L)', home, sun, other)], 'SELECT ''saved''') FROM d
  UNION ALL SELECT 13, 'Matt''s "not done" can''t remove her done', '1',
         pg_temp.rr_scenario(matt, ARRAY[
             format('INSERT INTO public.week_ready (household_id, starts_on, user_id) VALUES (%L, %L, %L)', home, sun, her),
             format('@DELETE FROM public.week_ready WHERE starts_on = %L', sun)],
           format('SELECT count(*)::text FROM public.week_ready WHERE household_id = %L AND starts_on = %L AND user_id = %L', home, sun, her)) FROM d
  UNION ALL SELECT 14, 'a week must start on a Sunday', 'denied',
         pg_temp.rr_scenario(matt, ARRAY[
             format('@INSERT INTO public.week_ready (starts_on, user_id) VALUES (%L, %L)', sun + 1, matt)], 'SELECT ''saved''') FROM d
  UNION ALL SELECT 15, 'an outsider sees none of their sheet', '0',
         pg_temp.rr_scenario(matt, ARRAY[matt_done],
           format('SELECT pg_temp.rr_seen_by(%L, %L)', other, 'SELECT count(*)::text FROM public.week_ready')) FROM d

  -- B. Change notes
  UNION ALL SELECT 20, 'Matt done, then swaps Thu → note before / after', 'Shrimp fried rice -> Chicken curry',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 21, 'she sees his note (and who made it)', 'matt',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)],
           format('SELECT pg_temp.rr_seen_by(%L, %L)', her,
             format('SELECT CASE WHEN user_id = %L THEN ''matt'' ELSE ''?'' END FROM public.week_changes WHERE starts_on = %L', matt, sun))) FROM d
  UNION ALL SELECT 22, 'a change before saying done makes no note', 'none',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 23, 'two swaps keep the first "before"', 'Shrimp fried rice -> Pad thai',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu),
             format('@UPDATE public.planned_meals SET name = ''Pad thai'' WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 24, 'swapping back removes the note', 'none',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu),
             format('@UPDATE public.planned_meals SET name = ''Shrimp fried rice'' WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 25, 'ticking cooked or reordering makes no note', 'none',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET cooked = true, cooked_at = now(), position = 3 WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 26, 'adding a meal to an empty day', '- -> Tacos',
         pg_temp.rr_scenario(matt, ARRAY[matt_done,
             format('@INSERT INTO public.planned_meals (planned_on, name, position, user_id) VALUES (%L, ''Tacos'', 0, %L)', fri, matt)], notes) FROM d
  UNION ALL SELECT 27, 'removing a meal', 'Shrimp fried rice -> -',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@DELETE FROM public.planned_meals WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 28, 'an add-on counts (the list buys it)', 'Shrimp fried rice -> Shrimp fried rice + extra shrimp',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET add_on = ''extra shrimp'' WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 29, 'moving Thu to Fri notes both days', 'Shrimp fried rice -> - | - -> Shrimp fried rice',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET planned_on = %L WHERE planned_on = %L', fri, thu)], notes) FROM d
  UNION ALL SELECT 30, 'her change (she hasn''t said done) makes no note', 'none',
         pg_temp.rr_scenario(her, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)], notes) FROM d
  UNION ALL SELECT 31, 'a change in another week makes no note', 'none',
         pg_temp.rr_scenario(matt, ARRAY[matt_done,
             format('@INSERT INTO public.planned_meals (planned_on, name, position, user_id) VALUES (%L, ''Tacos'', 0, %L)', sun + 9, matt)], notes) FROM d

  -- C. Clearing, and what nobody can do
  UNION ALL SELECT 40, '"Not done yet" clears his notes', 'none',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu),
             format('@DELETE FROM public.week_ready WHERE starts_on = %L AND user_id = %L', sun, matt)], notes) FROM d
  UNION ALL SELECT 41, 'saying done again starts his notes over', 'none',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu),
             format('@UPDATE public.week_ready SET done_at = now() WHERE starts_on = %L AND user_id = %L', sun, matt)], notes) FROM d
  UNION ALL SELECT 42, 'she can clear his note once the list has caught up', 'none',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)],
           format('SELECT pg_temp.rr_seen_by(%L, %L)', her,
             format('WITH x AS (DELETE FROM public.week_changes WHERE starts_on = %L RETURNING 1) SELECT CASE WHEN (SELECT count(*) FROM x) = 1 THEN ''none'' ELSE ''kept'' END', sun))) FROM d
  UNION ALL SELECT 43, 'a member can''t write a note by hand', 'denied',
         pg_temp.rr_scenario(her, ARRAY[
             format('@INSERT INTO public.week_changes (household_id, starts_on, planned_on, user_id, after_meals) VALUES (%L, %L, %L, %L, ''Fake'')', home, sun, thu, her)],
           'SELECT ''saved''') FROM d
  UNION ALL SELECT 44, 'an outsider sees none of their notes', '0',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal, matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)],
           format('SELECT pg_temp.rr_seen_by(%L, %L)', other, 'SELECT count(*)::text FROM public.week_changes')) FROM d
  UNION ALL SELECT 45, '"changed since confirmed" still stamps a confirmed week', 'stamped',
         pg_temp.rr_scenario(matt, ARRAY[thu_meal,
             format('INSERT INTO public.week_confirmations (household_id, starts_on, ends_on, user_id) VALUES (%L, %L, %L, %L)', home, sun, sun + 6, her),
             matt_done,
             format('@UPDATE public.planned_meals SET name = ''Chicken curry'' WHERE planned_on = %L', thu)],
           format('SELECT CASE WHEN changed_at IS NOT NULL THEN ''stamped'' ELSE ''not'' END FROM public.week_confirmations WHERE household_id = %L AND starts_on = %L', home, sun)) FROM d
)
SELECT attempt, expected, actual, (expected = actual) AS pass FROM attempts ORDER BY ord;

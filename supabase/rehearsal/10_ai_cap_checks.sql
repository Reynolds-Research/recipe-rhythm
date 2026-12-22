-- =========================================================================
-- Rehearsal — monthly AI cap. PREVIEW ONLY: refuses to run on a project with
-- real accounts. Run after 20261222000001_ai_monthly_cap.sql.
--
-- Every scenario runs in its own sub-transaction that is always undone. Then
-- ONE SELECT: expected vs actual. Costs are in millionths of a dollar, so
-- 2000000 = $2 and 20000000 = $20.
-- =========================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE email NOT LIKE '%@example.test') THEN
    RAISE EXCEPTION 'Refusing: this project has real accounts. Rehearsal scripts are for the preview project only.';
  END IF;
END $$;

-- Run the steps as p_role, read the probe, undo everything.
CREATE OR REPLACE FUNCTION pg_temp.rr_try(p_role text, p_steps text[], p_probe text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE s text; v text;
BEGIN
  BEGIN
    EXECUTE format('SET LOCAL ROLE %I', p_role);
    FOREACH s IN ARRAY p_steps LOOP EXECUTE s; END LOOP;
    EXECUTE p_probe INTO v;
    RAISE EXCEPTION 'rr_result:%', coalesce(v, 'null');
  EXCEPTION
    WHEN insufficient_privilege THEN RESET ROLE; RETURN 'denied';
    WHEN OTHERS THEN
      RESET ROLE;
      IF SQLERRM LIKE 'rr_result:%' THEN RETURN substr(SQLERRM, 11); END IF;
      RETURN 'error: ' || SQLERRM;
  END;
END $$;

-- "yes" or the reason it was refused, for p_user asking for p_cost.
CREATE OR REPLACE FUNCTION pg_temp.ask(p_user uuid, p_cost bigint)
RETURNS text LANGUAGE sql AS $$
  SELECT format($q$SELECT coalesce(r->>'reason', 'yes') FROM public.ai_budget_reserve(%L, 'analyze-recipe', %s, 2000000, 20000000) r$q$,
                p_user, p_cost)
$$;
-- A tab already run up by a household this month (or p_ago months ago).
CREATE OR REPLACE FUNCTION pg_temp.spent(p_household uuid, p_cost bigint, p_ago int DEFAULT 0)
RETURNS text LANGUAGE sql AS $$
  SELECT format($q$INSERT INTO public.ai_usage (household_id, month, endpoint, calls, cost_micros)
                   VALUES (%L, (date_trunc('month', now() AT TIME ZONE 'UTC') - interval '%s months')::date, 'grocery-list', 1, %s)$q$,
                p_household, p_ago, p_cost)
$$;

WITH
ours AS (
  SELECT m.user_id AS uid, m.household_id AS hid FROM public.household_members m
    JOIN public.ai_cap_exempt e USING (household_id) ORDER BY m.user_id LIMIT 1
),
guest AS (
  SELECT m.user_id AS uid, m.household_id AS hid FROM public.household_members m
   WHERE m.household_id NOT IN (SELECT household_id FROM public.ai_cap_exempt) ORDER BY m.user_id LIMIT 1
),
other AS (   -- another household that isn't exempt
  SELECT h.id AS hid FROM public.households h
   WHERE h.id NOT IN (SELECT household_id FROM public.ai_cap_exempt) AND h.id <> (SELECT hid FROM guest)
   ORDER BY h.id LIMIT 1
),
tab AS (SELECT 'SELECT calls || '' / '' || cost_micros FROM public.ai_usage WHERE endpoint = ''analyze-recipe''' AS q),
checks(ord, scenario, expected, actual) AS (
  SELECT 1, 'guest, nothing spent: allowed', 'yes',
         pg_temp.rr_try('service_role', '{}', pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 2, 'guest, exactly up to $2: allowed', 'yes',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM guest), 1955000)], pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 3, 'guest, one millionth past $2: refused', 'household',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM guest), 1955001)], pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 4, 'a refusal writes nothing', '0',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM guest), 2000000), pg_temp.ask((SELECT uid FROM guest), 45000)],
                        'SELECT count(*) FROM public.ai_usage WHERE endpoint = ''analyze-recipe''')
  UNION ALL SELECT 5, 'last month''s spending doesn''t count', 'yes',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM guest), 2000000, 1)], pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 6, 'other households at $20 together: guest refused', 'everyone',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM other), 19960000)], pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 7, 'our spending doesn''t use up the shared $20', 'yes',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM ours), 50000000)], pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 8, 'ours: allowed past $2 and when the shared $20 is gone', 'yes',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM ours), 5000000), pg_temp.spent((SELECT hid FROM other), 20000000)],
                        pg_temp.ask((SELECT uid FROM ours), 45000))
  UNION ALL SELECT 9, 'ours is still recorded', '1 / 45000',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.ask((SELECT uid FROM ours), 45000)], (SELECT q FROM tab))
  UNION ALL SELECT 10, 'two calls add up in one row', '2 / 90000',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.ask((SELECT uid FROM guest), 45000), pg_temp.ask((SELECT uid FROM guest), 45000)], (SELECT q FROM tab))
  UNION ALL SELECT 11, 'settle lowers the tab to the real cost', '1 / 21000',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.ask((SELECT uid FROM guest), 45000),
           format('SELECT public.ai_budget_settle(%L, date_trunc(''month'', now() AT TIME ZONE ''UTC'')::date, ''analyze-recipe'', -24000)', (SELECT hid FROM guest))],
           (SELECT q FROM tab))
  UNION ALL SELECT 12, 'settle never goes below zero', '1 / 0',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.ask((SELECT uid FROM guest), 45000),
           format('SELECT public.ai_budget_settle(%L, date_trunc(''month'', now() AT TIME ZONE ''UTC'')::date, ''analyze-recipe'', -99999)', (SELECT hid FROM guest))],
           (SELECT q FROM tab))
  UNION ALL SELECT 13, 'an account with no household: refused', 'no_household',
         pg_temp.rr_try('service_role', '{}', pg_temp.ask('11111111-2222-4333-8444-555555555555', 45000))
  UNION ALL SELECT 14, 'a negative cost is an error', 'error: ai_budget_reserve: cost and caps are required, and cost cannot be negative',
         pg_temp.rr_try('service_role', '{}', pg_temp.ask((SELECT uid FROM guest), -1))
  UNION ALL SELECT 15, 'last month''s $20 doesn''t count toward the shared limit', 'yes',
         pg_temp.rr_try('service_role', ARRAY[pg_temp.spent((SELECT hid FROM other), 20000000, 1)], pg_temp.ask((SELECT uid FROM guest), 45000))
  UNION ALL SELECT 20, 'signed-in person can''t read the tab', 'denied',
         pg_temp.rr_try('authenticated', '{}', 'SELECT count(*) FROM public.ai_usage')
  UNION ALL SELECT 21, 'signed-in person can''t exempt themselves', 'denied',
         pg_temp.rr_try('authenticated', ARRAY[format('INSERT INTO public.ai_cap_exempt (household_id) VALUES (%L)', (SELECT hid FROM guest))], 'SELECT 1')
  UNION ALL SELECT 22, 'signed-in person can''t lower their tab', 'denied',
         pg_temp.rr_try('authenticated', ARRAY[format('SELECT public.ai_budget_settle(%L, current_date, ''analyze-recipe'', -1)', (SELECT hid FROM guest))], 'SELECT 1')
  UNION ALL SELECT 23, 'signed-in person can''t run up someone''s tab', 'denied',
         pg_temp.rr_try('authenticated', '{}', pg_temp.ask((SELECT uid FROM ours), 1))
  UNION ALL SELECT 30, 'nothing left behind', '0', (SELECT count(*)::text FROM public.ai_usage)
)
SELECT ord, scenario, expected, actual, (expected = actual) AS pass FROM checks ORDER BY ord;

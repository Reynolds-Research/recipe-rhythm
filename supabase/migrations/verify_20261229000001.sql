-- verify_20261229000001 — delete account. Read-only, ONE SELECT: every row is
-- a check with expected / actual / pass. Safe on prod. What deleting does is
-- checked in supabase/rehearsal/12_delete_account_checks.sql (preview only).
WITH f AS (
  SELECT oid, prosecdef, proconfig, pg_get_userbyid(proowner) AS owner
    FROM pg_proc WHERE oid = to_regprocedure('public.rr_delete_account(uuid)')
), checks(ord, check_name, expected, actual) AS (
  SELECT 10, 'the function exists, runs with its owner''s rights, fixed search_path', 'true / true',
         (SELECT prosecdef || ' / ' || (proconfig @> ARRAY['search_path=""']) FROM f)
  UNION ALL SELECT 11, 'who can run it: server / signed-in / logged-out', 'true / false / false',
         (SELECT has_function_privilege('service_role', oid, 'EXECUTE') || ' / ' ||
                 has_function_privilege('authenticated', oid, 'EXECUTE') || ' / ' ||
                 has_function_privilege('anon', oid, 'EXECUTE') FROM f)
  UNION ALL SELECT 12, 'its owner may delete a sign-in', 'true',
         (SELECT has_table_privilege(owner, 'auth.users', 'DELETE') FROM f)::text
  -- A new table that names an account must be added to the function; this notices.
  UNION ALL SELECT 20, 'columns that name an account are the ones the function knows',
         'api_rate_limits.user_id, cook_nights.cook_id, cook_nights.user_id, grocery_lists.user_id, '
         'household_members.user_id, household_preferences.user_id, households.created_for, meal_plan_items.user_id, '
         'meal_plans.user_id, plan_drafts.user_id, planned_meals.assigned_to, planned_meals.user_id, '
         'vault_options.user_id, week_changes.user_id, week_confirmations.user_id, week_days.user_id, week_ready.user_id',
         (SELECT string_agg(r.relname || '.' || a.attname, ', ' ORDER BY (r.relname || '.' || a.attname) COLLATE "C")
            FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
           WHERE c.contype = 'f' AND c.confrelid = 'auth.users'::regclass AND c.connamespace = 'public'::regnamespace)
)
SELECT check_name, expected, actual, (expected IS NOT DISTINCT FROM actual) AS pass FROM checks ORDER BY ord;

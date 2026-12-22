-- verify_20261222000001 — monthly AI cap. Read-only, ONE SELECT: every row is
-- a check with expected / actual / pass. Safe on prod. How the caps behave is
-- checked in supabase/rehearsal/10_ai_cap_checks.sql (preview only).
WITH checks(ord, check_name, expected, actual) AS (
  SELECT 10, 'both tables exist with security on', '2',
         (SELECT count(*) FROM pg_class WHERE oid IN (to_regclass('public.ai_usage'), to_regclass('public.ai_cap_exempt'))
            AND relrowsecurity)::text
  UNION ALL SELECT 11, 'no security rules (server only)', '0',
         (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('ai_usage', 'ai_cap_exempt'))::text
  UNION ALL SELECT 12, 'signed-in and logged-out people have no table access', '0',
         (SELECT count(*)
            FROM unnest(ARRAY['anon', 'authenticated']) r(role)
            CROSS JOIN unnest(ARRAY['ai_usage', 'ai_cap_exempt']) t(tbl)
            CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p(priv)
           WHERE has_table_privilege(r.role, 'public.' || t.tbl, p.priv))::text
  UNION ALL SELECT 20, 'both functions exist, run with the caller''s rights, fixed search_path', '2',
         (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace
             AND proname IN ('ai_budget_reserve', 'ai_budget_settle')
             AND NOT prosecdef AND proconfig @> ARRAY['search_path=""'])::text
  UNION ALL SELECT 21, 'who can run them: server yes / signed-in / logged-out', '2 / 0 / 0',
         (SELECT count(*) FILTER (WHERE has_function_privilege('service_role', oid, 'EXECUTE')) || ' / ' ||
                 count(*) FILTER (WHERE has_function_privilege('authenticated', oid, 'EXECUTE')) || ' / ' ||
                 count(*) FILTER (WHERE has_function_privilege('anon', oid, 'EXECUTE'))
            FROM pg_proc WHERE pronamespace = 'public'::regnamespace
             AND proname IN ('ai_budget_reserve', 'ai_budget_settle'))
  UNION ALL SELECT 22, 'calls that arrive together are handled one at a time', 'true',
         (SELECT bool_or(prosrc LIKE '%PERFORM pg_advisory_xact_lock(hashtext(''ai_budget''))%')
            FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'ai_budget_reserve')::text
  UNION ALL SELECT 30, 'exempt: exactly one household, "Our kitchen", with 2 members', '1 / Our kitchen / 2',
         (SELECT count(*) || ' / ' || coalesce(string_agg(h.name, ', '), 'none') || ' / ' ||
                 coalesce(sum((SELECT count(*) FROM public.household_members m WHERE m.household_id = h.id)), 0)
            FROM public.ai_cap_exempt e JOIN public.households h ON h.id = e.household_id)
)
SELECT check_name, expected, actual, (expected = actual) AS pass FROM checks ORDER BY ord;

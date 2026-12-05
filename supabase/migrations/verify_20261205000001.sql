-- verify_20261205000001 — partner ready indicator (week_ready + week_changes).
-- Read-only (the one CREATE is a throwaway helper in pg_temp, gone when the
-- session ends). Then ONE SELECT: every row is a check with expected / actual / pass.
-- Safe on prod. The write checks (who can sign, how notes are written) are in
-- supabase/rehearsal/09_week_ready_checks.sql (preview only).
CREATE OR REPLACE FUNCTION pg_temp.rr_visible(p_role text, p_uid uuid, p_table text, p_where text DEFAULT 'true')
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  PERFORM set_config('request.jwt.claims',
    CASE WHEN p_uid IS NULL THEN json_build_object('role', p_role)::text
         ELSE json_build_object('sub', p_uid, 'role', p_role)::text END, false);
  EXECUTE format('SET ROLE %I', p_role);
  EXECUTE format('SELECT count(*) FROM public.%I WHERE %s', p_table, p_where) INTO n;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', false);
  RETURN n;
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', false);
  RAISE;
END $$;

WITH
outsider AS (SELECT '11111111-2222-4333-8444-555555555555'::uuid AS uid),
member AS (
  SELECT m.user_id AS uid, m.household_id AS hid
  FROM household_members m
  ORDER BY (SELECT count(*) FROM household_members x WHERE x.household_id = m.household_id) DESC, m.user_id
  LIMIT 1
),
checks(ord, check_name, expected, actual) AS (
  SELECT 10, 'week_ready: exists / security on / 4 membership rules', 'true / true / 4',
         (to_regclass('public.week_ready') IS NOT NULL)::text || ' / ' ||
         coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.week_ready')), false)::text || ' / ' ||
         (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'week_ready'
            AND (coalesce(p.qual,'') || coalesce(p.with_check,'')) LIKE '%is_household_member(household_id)%')::text
  UNION ALL SELECT 11, 'week_ready: insert / update / delete only for yourself', '3',
         (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'week_ready'
            AND cmd IN ('INSERT', 'UPDATE', 'DELETE')
            AND (coalesce(qual,'') || coalesce(with_check,'')) LIKE '%auth.uid()%')::text
  UNION ALL SELECT 12, 'week_ready: primary key', 'household_id, starts_on, user_id',
         coalesce((SELECT string_agg(a.attname, ', ' ORDER BY k.ord)
                     FROM pg_index i
                     CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum, ord)
                     JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
                    WHERE i.indrelid = to_regclass('public.week_ready') AND i.indisprimary), 'none')
  UNION ALL SELECT 13, 'week_changes: exists / security on / rules (select, delete) / members can''t insert or update',
         'true / true / 2 / false / false',
         (to_regclass('public.week_changes') IS NOT NULL)::text || ' / ' ||
         coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.week_changes')), false)::text || ' / ' ||
         (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'week_changes'
            AND p.cmd IN ('SELECT', 'DELETE') AND p.qual LIKE '%is_household_member(household_id)%')::text || ' / ' ||
         coalesce(has_table_privilege('authenticated', 'public.week_changes', 'insert'), true)::text || ' / ' ||
         coalesce(has_table_privilege('authenticated', 'public.week_changes', 'update'), true)::text
  UNION ALL SELECT 14, 'logged-out key: week_ready select / week_changes select', 'false / false',
         has_table_privilege('anon', 'public.week_ready', 'select')::text || ' / ' ||
         has_table_privilege('anon', 'public.week_changes', 'select')::text
  UNION ALL SELECT 20, 'planned_meals note triggers (before / after) + reset trigger on week_ready', '3',
         (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND (
             (tgrelid = 'public.planned_meals'::regclass AND tgname IN ('planned_meals_week_change_before', 'planned_meals_week_change_after'))
          OR (tgrelid = to_regclass('public.week_ready') AND tgname = 'week_ready_reset_notes')))::text
  UNION ALL SELECT 21, 'note functions can''t be called directly by members', 'false / false / false',
         has_function_privilege('authenticated', 'public.rr_week_change_before()', 'execute')::text || ' / ' ||
         has_function_privilege('authenticated', 'public.rr_week_change_after()', 'execute')::text || ' / ' ||
         has_function_privilege('authenticated', 'public.rr_day_meals(uuid, date)', 'execute')::text
  UNION ALL SELECT 22, '"changed since confirmed" trigger still there', '1',
         (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = 'public.planned_meals'::regclass
            AND tgname = 'planned_meals_mark_week_changed')::text
  UNION ALL SELECT 30, 'live updates: tables in supabase_realtime',
         'cook_nights, planned_meals, week_changes, week_confirmations, week_ready',
         coalesce((SELECT string_agg(tablename, ', ' ORDER BY tablename) FROM pg_publication_tables
                    WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                      AND tablename IN ('planned_meals', 'cook_nights', 'week_confirmations', 'week_ready', 'week_changes')), 'none')
  UNION ALL SELECT 40, 'outsider sees 0 rows: week_ready / week_changes', '0 / 0',
         pg_temp.rr_visible('authenticated', (SELECT uid FROM outsider), 'week_ready')::text || ' / ' ||
         pg_temp.rr_visible('authenticated', (SELECT uid FROM outsider), 'week_changes')::text
  UNION ALL SELECT 41, 'member sees own household''s sheet (all) / other households (none)',
         (SELECT count(*) FROM week_ready WHERE household_id = (SELECT hid FROM member))::text || ' / 0',
         pg_temp.rr_visible('authenticated', (SELECT uid FROM member), 'week_ready',
                            format('household_id = %L', (SELECT hid FROM member)))::text || ' / ' ||
         pg_temp.rr_visible('authenticated', (SELECT uid FROM member), 'week_ready',
                            format('household_id <> %L', (SELECT hid FROM member)))::text
)
SELECT check_name, expected, actual, (expected = actual) AS pass
FROM checks ORDER BY ord;

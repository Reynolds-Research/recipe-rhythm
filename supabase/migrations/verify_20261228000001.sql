-- verify_20261228000001 — household look. Read-only, ONE SELECT: every row is
-- a check with expected / actual / pass. Safe on prod.
WITH checks(ord, check_name, expected, actual) AS (
  SELECT 10, 'look column: type / required / default', 'text / NO / ''recipe-rhythm''::text',
         (SELECT data_type || ' / ' || is_nullable || ' / ' || column_default
            FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'households' AND column_name = 'look')
  UNION ALL SELECT 11, 'only the two known looks are allowed', '1',
         (SELECT count(*) FROM pg_constraint
           WHERE conrelid = 'public.households'::regclass AND conname = 'households_look_valid'
             AND pg_get_constraintdef(oid) LIKE '%recipe-rhythm%for-my-wife%')::text
  UNION ALL SELECT 20, 'For My Wife: exactly one household, "Our kitchen", with 2 members', '1 / Our kitchen / 2',
         (SELECT count(*) || ' / ' || coalesce(string_agg(h.name, ', '), 'none') || ' / ' ||
                 coalesce(sum((SELECT count(*) FROM public.household_members m WHERE m.household_id = h.id)), 0)
            FROM public.households h WHERE h.look = 'for-my-wife')
  UNION ALL SELECT 30, 'security on; rules: read / write', 'true / 1 / 0',
         (SELECT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.households'::regclass) || ' / ' ||
                 count(*) FILTER (WHERE cmd = 'SELECT') || ' / ' || count(*) FILTER (WHERE cmd <> 'SELECT')
            FROM pg_policies WHERE schemaname = 'public' AND tablename = 'households')
)
SELECT check_name, expected, actual, (expected IS NOT DISTINCT FROM actual) AS pass FROM checks ORDER BY ord;

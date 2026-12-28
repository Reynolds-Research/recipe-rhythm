-- PREVIEW ONLY. What rr_delete_account does (20261229000001). Everything is
-- undone: each block ends by raising an error whose text is the result.
-- Refuses to run where there are real accounts. Every item should say ok.
DO $$
DECLARE
  her uuid; him uuid; solo uuid; home uuid; solo_home uuid; old_home uuid; his_list uuid;
  nobody constant uuid := '00000000-0000-4000-8000-000000000000';
  r text := ''; kept_before int; n int; v jsonb; w date := date_trunc('week', current_date)::date - 1;
  mon date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  others text; others_after text;
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE email NOT LIKE '%@example.test') THEN
    RAISE EXCEPTION 'Refusing: this project has real accounts.';
  END IF;
  SELECT id INTO her FROM auth.users WHERE email = 'her@example.test';
  SELECT id INTO him FROM auth.users WHERE email = 'matt@example.test';
  SELECT id INTO solo FROM auth.users WHERE email = 'other@example.test';
  SELECT household_id INTO home FROM public.household_members WHERE user_id = him;
  SELECT household_id INTO solo_home FROM public.household_members WHERE user_id = solo;
  SELECT id INTO old_home FROM public.households WHERE created_for = him;

  -- He adds something of every kind to the shared kitchen, and so does the solo account to theirs.
  INSERT INTO public.vault (user_id, household_id, name) VALUES (him, home, 'His chili'), (solo, solo_home, 'Solo stew');
  INSERT INTO public.meals (user_id, household_id, name, eaten_on) VALUES (him, home, 'His toast', current_date);
  INSERT INTO public.vault_options (user_id, household_id, category, value) VALUES (him, home, 'cuisine', 'Test-only');
  INSERT INTO public.meal_plans (user_id, household_id, period_start, period_end) VALUES (him, home, '2031-01-01', '2031-01-05');
  INSERT INTO public.meal_plan_items (user_id, household_id, meal_plan_id, scheduled_date, position, name)
    SELECT him, home, id, '2031-01-01', 0, 'His old plan' FROM public.meal_plans WHERE period_start = '2031-01-01';
  INSERT INTO public.grocery_lists (user_id, household_id) VALUES (him, home) RETURNING id INTO his_list;
  UPDATE public.household_preferences SET user_id = him WHERE household_id = home;
  INSERT INTO public.planned_meals (user_id, household_id, planned_on, name, assigned_to)
    VALUES (him, home, w + 1, 'His pie', him), (her, home, w + 2, 'Her soup', him), (solo, solo_home, w + 1, 'Solo pie', NULL);
  INSERT INTO public.cook_nights (household_id, cooks_on, cook_id, user_id)
    VALUES (home, '2031-02-01', him, him), (home, '2031-02-02', him, her), (home, '2031-02-03', her, him);
  INSERT INTO public.week_ready (household_id, starts_on, user_id) VALUES (home, w, him);
  INSERT INTO public.ai_usage (household_id, month, endpoint, calls, cost_micros) VALUES
    (solo_home, mon, 'test', 3, 500), (home, mon, 'test', 1, 70), (nobody, mon, 'test', 1, 10);
  SELECT count(*) INTO kept_before FROM public.vault WHERE household_id = home;
  SELECT md5(string_agg(t::text, '|' ORDER BY t.id)) INTO others FROM public.vault t WHERE household_id = solo_home;

  -- 1. One of two leaves.
  v := public.rr_delete_account(him);
  r := r || 'answer ' || CASE WHEN v->>'kitchen' = 'kept' THEN 'ok' ELSE 'BAD ' || v::text END;
  SELECT count(*) INTO n FROM public.vault WHERE household_id = home;
  r := r || ' | recipes kept ' || CASE WHEN n = kept_before THEN 'ok' ELSE 'BAD ' || n END;
  SELECT count(*) INTO n FROM public.vault WHERE name = 'His chili' AND user_id IS NULL;
  r := r || ' | his recipe has no name on it ' || CASE WHEN n = 1 THEN 'ok' ELSE 'BAD' END;
  SELECT (SELECT count(*) FROM public.meal_plans WHERE period_start = '2031-01-01' AND user_id = her)
       + (SELECT count(*) FROM public.meal_plan_items WHERE name = 'His old plan' AND user_id = her)
       + (SELECT count(*) FROM public.vault_options WHERE value = 'Test-only' AND user_id = her)
       + (SELECT count(*) FROM public.household_preferences WHERE household_id = home AND user_id = her)
       + (SELECT count(*) FROM public.planned_meals WHERE household_id = home AND name IN ('His pie', 'Her soup') AND assigned_to IS NULL)
       + (SELECT count(*) FROM public.grocery_lists WHERE id = his_list AND user_id = her)
       + (SELECT count(*) FROM public.meals WHERE household_id = home AND name = 'His toast' AND user_id IS NULL)
    INTO n;
  r := r || ' | plans, options, preferences, grocery list, meal stay ' || CASE WHEN n = 8 THEN 'ok' ELSE 'BAD ' || n END;
  SELECT count(*) INTO n FROM public.cook_nights WHERE cooks_on BETWEEN '2031-02-01' AND '2031-02-03';
  r := r || ' | only her night left ' || CASE WHEN n = 1 THEN 'ok' ELSE 'BAD ' || n END;
  SELECT count(*) INTO n FROM public.week_ready WHERE user_id = him;
  r := r || ' | his ready note gone ' || CASE WHEN n = 0 THEN 'ok' ELSE 'BAD' END;
  SELECT count(*) INTO n FROM public.households WHERE id = old_home;
  r := r || ' | his old empty kitchen gone ' || CASE WHEN old_home IS NOT NULL AND n = 0 THEN 'ok' ELSE 'BAD' END;
  SELECT count(*) INTO n FROM public.household_members WHERE household_id = home;
  r := r || ' | she is still a member ' || CASE WHEN n = 1 THEN 'ok' ELSE 'BAD' END;
  SELECT count(*) INTO n FROM auth.users WHERE id = him;
  r := r || ' | his sign-in gone ' || CASE WHEN n = 0 THEN 'ok' ELSE 'BAD' END;
  SELECT md5(string_agg(t::text, '|' ORDER BY t.id)) INTO others_after FROM public.vault t WHERE household_id = solo_home;
  r := r || ' | other kitchens untouched ' || CASE WHEN others = others_after THEN 'ok' ELSE 'BAD' END;

  -- 2. The last one leaves.
  v := public.rr_delete_account(solo);
  r := r || ' | last one: answer ' || CASE WHEN v->>'kitchen' = 'deleted' THEN 'ok' ELSE 'BAD ' || v::text END;
  n := 0;
  FOR others IN SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
                 WHERE c.table_schema = 'public' AND c.column_name = 'household_id' AND t.table_type = 'BASE TABLE' LOOP
    EXECUTE format('SELECT $1 + count(*)::int FROM public.%I WHERE household_id = $2', others) INTO n USING n, solo_home;
  END LOOP;
  r := r || ' | nothing left in any table ' || CASE WHEN n = 0 THEN 'ok' ELSE 'BAD ' || n END;
  SELECT cost_micros INTO n FROM public.ai_usage WHERE household_id = nobody AND endpoint = 'test';
  r := r || ' | AI spending still counted ' || CASE WHEN n = 510 THEN 'ok' ELSE 'BAD ' || n END;

  -- 3. Then she leaves too, and running it again does nothing.
  v := public.rr_delete_account(her);
  SELECT count(*) INTO n FROM public.households WHERE id = home;
  r := r || ' | she was the last: kitchen gone ' || CASE WHEN n = 0 AND v->>'kitchen' = 'deleted' THEN 'ok' ELSE 'BAD' END;
  SELECT cost_micros INTO n FROM public.ai_usage WHERE household_id = nobody AND endpoint = 'test';
  r := r || ' | the exempt kitchen''s spending is not added ' || CASE WHEN n = 510 THEN 'ok' ELSE 'BAD ' || n END;
  PERFORM public.rr_delete_account(her);
  SELECT count(*) INTO n FROM public.vault WHERE household_id = nobody;
  r := r || ' | legacy rows untouched ' || CASE WHEN n > 0 THEN 'ok' ELSE 'BAD' END;
  RAISE EXCEPTION 'RESULT (all undone): %', r;
END $$;

-- The app can't run it. Expect: signed-in refused | logged-out refused
DO $$
DECLARE r text := '';
BEGIN
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.rr_delete_account(gen_random_uuid()); r := r || 'signed-in RAN';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'signed-in refused'; END;
  SET LOCAL ROLE anon;
  BEGIN PERFORM public.rr_delete_account(gen_random_uuid()); r := r || ' | logged-out RAN';
  EXCEPTION WHEN insufficient_privilege THEN r := r || ' | logged-out refused'; END;
  RAISE EXCEPTION 'RESULT (all undone): %', r;
END $$;

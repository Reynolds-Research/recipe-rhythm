-- PREVIEW ONLY. How households.look behaves (20261228000001). Everything is
-- undone: the block ends by raising an error whose text is the result. Expect
--   our member sees 1:for-my-wife | solo sees 1:recipe-rhythm |
--   solo update refused | bad look refused | new household recipe-rhythm
DO $$
DECLARE her uuid; solo uuid; n int; r text := ''; v text;
BEGIN
  SELECT m.user_id INTO her FROM public.household_members m JOIN public.households h ON h.id = m.household_id WHERE h.name = 'Our kitchen' LIMIT 1;
  SELECT m.user_id INTO solo FROM public.household_members m JOIN public.households h ON h.id = m.household_id WHERE h.name = 'My kitchen' LIMIT 1;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', her, 'role', 'authenticated')::text, true);
  SELECT count(*) || ':' || string_agg(look, ',') INTO v FROM public.households; r := r || 'our member sees ' || v;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', solo, 'role', 'authenticated')::text, true);
  SELECT count(*) || ':' || string_agg(look, ',') INTO v FROM public.households; r := r || ' | solo sees ' || v;
  BEGIN UPDATE public.households SET look = 'for-my-wife'; GET DIAGNOSTICS n = ROW_COUNT; r := r || ' | solo update rows ' || n;
  EXCEPTION WHEN insufficient_privilege THEN r := r || ' | solo update refused'; END;
  RESET ROLE;
  BEGIN INSERT INTO public.households (name, look) VALUES ('x', 'purple'); r := r || ' | bad look ACCEPTED';
  EXCEPTION WHEN check_violation THEN r := r || ' | bad look refused'; END;
  INSERT INTO public.households (name) VALUES ('x') RETURNING look INTO v; r := r || ' | new household ' || v;
  RAISE EXCEPTION 'RESULT (all undone): %', r;
END $$;

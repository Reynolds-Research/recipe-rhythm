-- =========================================================================
-- Migration: 20261229000001_delete_account
-- Lets someone delete their own account (PRD-010 2.2, Apple guideline 5.1.1(v)).
-- Undo: rollback_20261229000001.sql
-- =========================================================================
--
-- Mental model: moving out. If you live alone, everything in the kitchen goes.
-- If someone else still lives there, the kitchen stays theirs and only what
-- was personal to you goes, along with your name on what you added.
--
-- One function, so it is all or nothing: a failure halfway undoes everything.
-- Only the API server (service-role key) can run it, after checking who is
-- asking (api/_lib/deleteAccountHandler.js). The server deletes the photos,
-- which the database can't reach.
--
-- What the last person leaving can't erase: how much AI their kitchen used.
-- The amounts move, with no link to them, to the memberless "Unowned legacy
-- rows" household, so deleting an account doesn't reset everyone's shared
-- $20 (ADR-006).
--
-- Idempotent: OR REPLACE. Running it for an account that is gone does nothing.

CREATE OR REPLACE FUNCTION public.rr_delete_account(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  c_nobody constant uuid := '00000000-0000-4000-8000-000000000000';
  v_home   uuid;
  v_heir   uuid;    -- who stays
  v_empty  uuid[];  -- kitchens nobody is left in
  t        text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'rr_delete_account: an account is required';
  END IF;

  SELECT m.household_id INTO v_home FROM public.household_members m WHERE m.user_id = p_user_id;
  -- Two people leaving at the same moment take turns, so the second sees they are the last.
  PERFORM 1 FROM public.households h WHERE h.id = v_home FOR UPDATE;
  SELECT m.user_id INTO v_heir FROM public.household_members m
   WHERE m.household_id = v_home AND m.user_id <> p_user_id
   ORDER BY m.joined_at, m.user_id LIMIT 1;

  -- Their kitchen if nobody stays, and the one they had before they joined somebody else's.
  SELECT coalesce(array_agg(h.id), '{}') INTO v_empty FROM public.households h
   WHERE h.id <> c_nobody
     AND (h.id = v_home OR h.created_for = p_user_id)
     AND NOT EXISTS (SELECT 1 FROM public.household_members m
                      WHERE m.household_id = h.id AND m.user_id <> p_user_id);

  IF cardinality(v_empty) > 0 THEN
    -- Same lock as ai_budget_reserve, so a call in progress can't slip in between.
    PERFORM pg_advisory_xact_lock(hashtext('ai_budget'));
    INSERT INTO public.households (id, name, created_for) VALUES (c_nobody, 'Unowned legacy rows', NULL)
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.ai_usage AS u (household_id, month, endpoint, calls, cost_micros)
    SELECT c_nobody, a.month, a.endpoint, sum(a.calls), sum(a.cost_micros)
      FROM public.ai_usage a
     WHERE a.household_id = ANY (v_empty)
       AND NOT EXISTS (SELECT 1 FROM public.ai_cap_exempt e WHERE e.household_id = a.household_id)
     GROUP BY a.month, a.endpoint
    ON CONFLICT (household_id, month, endpoint) DO UPDATE
       SET calls = u.calls + EXCLUDED.calls, cost_micros = u.cost_micros + EXCLUDED.cost_micros, updated_at = now();

    -- Children before parents. The tables not listed go with the household itself.
    FOREACH t IN ARRAY ARRAY['meal_plan_items', 'grocery_lists', 'meal_plans', 'meals', 'planned_meals',
                             'vault', 'vault_options', 'household_preferences', 'plan_drafts'] LOOP
      EXECUTE format('DELETE FROM public.%I WHERE household_id = ANY ($1)', t) USING v_empty;
    END LOOP;
    DELETE FROM public.households h WHERE h.id = ANY (v_empty);
  END IF;

  -- What stays with the others: take this account's id off it. Where a row must
  -- have someone, it becomes the person who stays.
  IF v_heir IS NOT NULL THEN
    FOREACH t IN ARRAY ARRAY['meal_plans', 'meal_plan_items', 'grocery_lists', 'vault_options', 'household_preferences'] LOOP
      EXECUTE format('UPDATE public.%I SET user_id = $1 WHERE user_id = $2 AND household_id = $3', t)
        USING v_heir, p_user_id, v_home;
    END LOOP;
  END IF;
  DELETE FROM public.meal_plans p WHERE p.user_id = p_user_id;     -- strays; its rule would block the last step
  UPDATE public.vault v SET user_id = NULL WHERE v.user_id = p_user_id;
  UPDATE public.meals m SET user_id = NULL WHERE m.user_id = p_user_id;
  -- Before the membership goes: a trigger on cook_nights checks that the cook is a member.
  DELETE FROM public.cook_nights n WHERE n.cook_id = p_user_id;
  UPDATE public.cook_nights n SET user_id = NULL WHERE n.user_id = p_user_id;

  -- The sign-in itself. The rest of what is theirs goes with it: membership and
  -- name, "I'm done picking", change notes, draft, sessions.
  DELETE FROM auth.users u WHERE u.id = p_user_id;

  RETURN jsonb_build_object('kitchen', CASE WHEN v_heir IS NULL THEN 'deleted' ELSE 'kept' END);
END $$;

REVOKE ALL ON FUNCTION public.rr_delete_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rr_delete_account(uuid) TO service_role;

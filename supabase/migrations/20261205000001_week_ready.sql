-- =========================================================================
-- Migration: 20261205000001_week_ready
-- Partner ready indicator ("Who's ready", design A, decided by Matt
-- 2026-11-29). Builds on PRD-008 phase 3 (cook_nights) and the calendar data
-- (planned_meals, week_confirmations).
-- Undo: rollback_20261205000001.sql
-- =========================================================================
--
-- Mental model: a sign-in sheet per week.
--
--   week_ready    one row per household + week + person: "I'm done picking",
--                 and when (done_at). No row = still picking. Tapping
--                 "Not done yet" deletes your row. Only you can sign for
--                 yourself; both members can read the sheet.
--   week_changes  the change note. After you said you're done, a change you
--                 make to a day's meals in that week (add, remove, rename,
--                 move, add-on) is written here: what the day had when you
--                 first changed it (before_meals) and what it has now
--                 (after_meals). One note per person + day; changing it back
--                 removes the note. Written ONLY by the database (triggers),
--                 so the note on her phone and the grocery-list banner can't
--                 disagree. Members may read and clear notes (the app clears
--                 them once the grocery list has caught up: Confirm, Update
--                 list, Keep as is).
--
-- Never blocking (Matt, 2026-11-29): nothing here stops anyone confirming.
--
-- Live updates: the five tables the Prep Table shows are added to Supabase
-- Realtime's publication, so the other phone refreshes on its own. Realtime
-- still applies each table's security rules to what it sends.
--
-- Idempotent: IF NOT EXISTS / OR REPLACE / DROP ... IF EXISTS throughout.

-- ---------------------------------------------------------------------------
-- 1. week_ready
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.week_ready (
  household_id  uuid NOT NULL DEFAULT public.current_household_id()
                  REFERENCES public.households(id) ON DELETE CASCADE,
  starts_on     date NOT NULL,                 -- the week's Sunday
  user_id       uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  done_at       timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, starts_on, user_id),
  CONSTRAINT week_ready_starts_on_sunday CHECK (extract(dow FROM starts_on) = 0)
);

DROP TRIGGER IF EXISTS week_ready_set_updated_at ON public.week_ready;
CREATE TRIGGER week_ready_set_updated_at BEFORE UPDATE ON public.week_ready
  FOR EACH ROW EXECUTE FUNCTION public.rr_set_updated_at();

ALTER TABLE public.week_ready ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS week_ready_select_household ON public.week_ready;
CREATE POLICY week_ready_select_household ON public.week_ready FOR SELECT TO authenticated
  USING (public.is_household_member(household_id));

DROP POLICY IF EXISTS week_ready_insert_household ON public.week_ready;
CREATE POLICY week_ready_insert_household ON public.week_ready FOR INSERT TO authenticated
  WITH CHECK (public.is_household_member(household_id) AND user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS week_ready_update_household ON public.week_ready;
CREATE POLICY week_ready_update_household ON public.week_ready FOR UPDATE TO authenticated
  USING (public.is_household_member(household_id) AND user_id = (SELECT auth.uid()))
  WITH CHECK (public.is_household_member(household_id) AND user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS week_ready_delete_household ON public.week_ready;
CREATE POLICY week_ready_delete_household ON public.week_ready FOR DELETE TO authenticated
  USING (public.is_household_member(household_id) AND user_id = (SELECT auth.uid()));

REVOKE ALL ON public.week_ready FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.week_ready TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. week_changes (the change note)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.week_changes (
  household_id  uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  starts_on     date NOT NULL,                 -- the week's Sunday
  planned_on    date NOT NULL,                 -- the day that changed
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, -- who changed it
  before_meals  text,                          -- the day's meals before (NULL = none)
  after_meals   text,                          -- the day's meals now (NULL = none)
  changed_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, starts_on, planned_on, user_id)
);

ALTER TABLE public.week_changes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS week_changes_select_household ON public.week_changes;
CREATE POLICY week_changes_select_household ON public.week_changes FOR SELECT TO authenticated
  USING (public.is_household_member(household_id));

DROP POLICY IF EXISTS week_changes_delete_household ON public.week_changes;
CREATE POLICY week_changes_delete_household ON public.week_changes FOR DELETE TO authenticated
  USING (public.is_household_member(household_id));

-- No insert / update rules and no grants for them: only the triggers write notes.
REVOKE ALL ON public.week_changes FROM anon, authenticated;
GRANT SELECT, DELETE ON public.week_changes TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Writing the note: two triggers on planned_meals.
--    BEFORE the change: remember what the day had (only the first time).
--    AFTER the change:  record what it has now; drop the note if it's back
--                       to how it was.
--    Only for a person who has said they're done for that week, and only
--    for changes the grocery list cares about (not ticks or reordering).
-- ---------------------------------------------------------------------------

-- "Chicken curry, Rice + shrimp" — a day's meals as one line, in order.
CREATE OR REPLACE FUNCTION public.rr_day_meals(p_household uuid, p_day date)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT string_agg(pm.name || coalesce(' + ' || pm.add_on, ''), ', '
                    ORDER BY pm.position, pm.created_at, pm.id)
    FROM public.planned_meals pm
   WHERE pm.household_id = p_household AND pm.planned_on = p_day
$$;
REVOKE ALL ON FUNCTION public.rr_day_meals(uuid, date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.rr_week_start(p_day date)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_day - extract(dow FROM p_day)::int
$$;

-- The days a change touches (old day and/or new day), or none when the
-- change doesn't matter to the list.
CREATE OR REPLACE FUNCTION public.rr_note_days(p_op text, p_old public.planned_meals, p_new public.planned_meals)
RETURNS date[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF p_op = 'UPDATE'
     AND p_old.planned_on IS NOT DISTINCT FROM p_new.planned_on
     AND p_old.name       IS NOT DISTINCT FROM p_new.name
     AND p_old.add_on     IS NOT DISTINCT FROM p_new.add_on THEN
    RETURN ARRAY[]::date[];
  END IF;
  RETURN ARRAY(
    SELECT DISTINCT d FROM unnest(ARRAY[
      CASE WHEN p_op IN ('UPDATE', 'DELETE') THEN p_old.planned_on END,
      CASE WHEN p_op IN ('INSERT', 'UPDATE') THEN p_new.planned_on END
    ]) AS d WHERE d IS NOT NULL);
END $$;

CREATE OR REPLACE FUNCTION public.rr_week_change_before()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  hh    uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.household_id ELSE NEW.household_id END;
  d     date;
BEGIN
  IF actor IS NULL OR current_setting('rr.legacy_copy', true) = 'on' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  FOREACH d IN ARRAY public.rr_note_days(TG_OP,
      CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD END,
      CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW END) LOOP
    IF EXISTS (SELECT 1 FROM public.week_ready r
                WHERE r.household_id = hh AND r.starts_on = public.rr_week_start(d)
                  AND r.user_id = actor) THEN
      INSERT INTO public.week_changes (household_id, starts_on, planned_on, user_id, before_meals, after_meals)
      VALUES (hh, public.rr_week_start(d), d, actor, public.rr_day_meals(hh, d), public.rr_day_meals(hh, d))
      ON CONFLICT (household_id, starts_on, planned_on, user_id) DO NOTHING;
    END IF;
  END LOOP;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE OR REPLACE FUNCTION public.rr_week_change_after()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  hh    uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.household_id ELSE NEW.household_id END;
  d     date;
  now_meals text;
BEGIN
  IF actor IS NULL OR current_setting('rr.legacy_copy', true) = 'on' THEN
    RETURN NULL;
  END IF;
  FOREACH d IN ARRAY public.rr_note_days(TG_OP,
      CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD END,
      CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW END) LOOP
    now_meals := public.rr_day_meals(hh, d);
    UPDATE public.week_changes c
       SET after_meals = now_meals, changed_at = now()
     WHERE c.household_id = hh AND c.starts_on = public.rr_week_start(d)
       AND c.planned_on = d AND c.user_id = actor;
    DELETE FROM public.week_changes c
     WHERE c.household_id = hh AND c.starts_on = public.rr_week_start(d)
       AND c.planned_on = d AND c.user_id = actor
       AND c.before_meals IS NOT DISTINCT FROM c.after_meals;
  END LOOP;
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.rr_week_change_before() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rr_week_change_after()  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS planned_meals_week_change_before ON public.planned_meals;
CREATE TRIGGER planned_meals_week_change_before BEFORE INSERT OR UPDATE OR DELETE ON public.planned_meals
  FOR EACH ROW EXECUTE FUNCTION public.rr_week_change_before();

DROP TRIGGER IF EXISTS planned_meals_week_change_after ON public.planned_meals;
CREATE TRIGGER planned_meals_week_change_after AFTER INSERT OR UPDATE OR DELETE ON public.planned_meals
  FOR EACH ROW EXECUTE FUNCTION public.rr_week_change_after();

-- Saying "done" again, or "not done yet", starts your notes for that week over.
CREATE OR REPLACE FUNCTION public.rr_week_ready_reset_notes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.week_changes c
   WHERE c.household_id = OLD.household_id AND c.starts_on = OLD.starts_on AND c.user_id = OLD.user_id;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.rr_week_ready_reset_notes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS week_ready_reset_notes ON public.week_ready;
CREATE TRIGGER week_ready_reset_notes AFTER UPDATE OR DELETE ON public.week_ready
  FOR EACH ROW EXECUTE FUNCTION public.rr_week_ready_reset_notes();

-- ---------------------------------------------------------------------------
-- 4. Live updates (Supabase Realtime). Only adds tables not already there.
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  FOREACH t IN ARRAY ARRAY['planned_meals', 'cook_nights', 'week_confirmations', 'week_ready', 'week_changes'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

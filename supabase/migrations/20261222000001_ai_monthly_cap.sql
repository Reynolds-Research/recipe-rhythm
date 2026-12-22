-- =========================================================================
-- Migration: 20261222000001_ai_monthly_cap
-- Monthly AI spending cap (ADR-006, decided by Matt 2026-12-22):
--   $2 a month per household, $20 a month for all households together.
--   Matt and Sara's household is exempt from both (still recorded).
-- Undo: rollback_20261222000001.sql
-- =========================================================================
--
-- Mental model: a bar tab. Before each AI call the server puts the most that
-- call could cost on the household's tab (reserve). If that would go past
-- the household's limit, or past everyone's shared limit, the call never
-- happens. When the call comes back, the tab is corrected to what it really
-- cost (settle). If the server dies in between, the higher amount stays, so
-- the tab can run ahead of the bill but not behind it.
--
--   ai_usage       one row per household + month + endpoint: calls, cost.
--   ai_cap_exempt  households the limits don't apply to.
--
-- Money is in millionths of a dollar: $3 per million tokens = 3 per token.
-- Months are UTC, like Anthropic's bill. The dollar limits live in
-- api/_lib/aiBudget.js, next to the prices, and are passed in on each call.
--
-- Only the API server (service-role key) can touch any of this. RLS is on
-- with no rules, so the app and logged-out visitors get nothing.
--
-- Idempotent: IF NOT EXISTS / OR REPLACE / ON CONFLICT throughout.

CREATE TABLE IF NOT EXISTS public.ai_usage (
  household_id  uuid        NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  month         date        NOT NULL,             -- the 1st, UTC
  endpoint      text        NOT NULL,
  calls         integer     NOT NULL DEFAULT 0,
  cost_micros   bigint      NOT NULL DEFAULT 0,   -- millionths of a dollar
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, month, endpoint),
  CONSTRAINT ai_usage_month_is_first CHECK (extract(day FROM month) = 1),
  CONSTRAINT ai_usage_cost_not_negative CHECK (cost_micros >= 0)
);
CREATE INDEX IF NOT EXISTS ai_usage_month_idx ON public.ai_usage (month);

CREATE TABLE IF NOT EXISTS public.ai_cap_exempt (
  household_id  uuid        PRIMARY KEY REFERENCES public.households(id) ON DELETE CASCADE,
  added_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_usage      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_cap_exempt ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage, public.ai_cap_exempt FROM PUBLIC, anon, authenticated;
GRANT  ALL ON public.ai_usage, public.ai_cap_exempt TO service_role;

-- Matt and Sara's household. The name was set by 20261101000001 and the app
-- has no way to change it.
INSERT INTO public.ai_cap_exempt (household_id)
SELECT h.id FROM public.households h WHERE h.name = 'Our kitchen'
ON CONFLICT (household_id) DO NOTHING;

-- Ask to spend up to p_cost_micros. Returns
--   { allowed: true,  household_id, month }                    (now on the tab)
--   { allowed: false, reason, resets_on }                      (nothing written)
-- reason: 'household' (its own limit), 'everyone' (the shared one),
-- 'no_household' (the account isn't in one).
CREATE OR REPLACE FUNCTION public.ai_budget_reserve(
  p_user_id              uuid,
  p_endpoint             text,
  p_cost_micros          bigint,
  p_household_cap_micros bigint,
  p_total_cap_micros     bigint
) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_month     date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  v_resets    date := (date_trunc('month', now() AT TIME ZONE 'UTC') + interval '1 month')::date;
  v_household uuid;
  v_used      bigint;
BEGIN
  IF p_cost_micros IS NULL OR p_cost_micros < 0
     OR p_household_cap_micros IS NULL OR p_total_cap_micros IS NULL THEN
    RAISE EXCEPTION 'ai_budget_reserve: cost and caps are required, and cost cannot be negative';
  END IF;

  SELECT m.household_id INTO v_household
    FROM public.household_members m WHERE m.user_id = p_user_id;
  IF v_household IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'no_household', 'resets_on', v_resets);
  END IF;

  -- One at a time, so calls arriving together can't each see the same room left.
  PERFORM pg_advisory_xact_lock(hashtext('ai_budget'));

  IF NOT EXISTS (SELECT 1 FROM public.ai_cap_exempt e WHERE e.household_id = v_household) THEN
    SELECT coalesce(sum(u.cost_micros), 0) INTO v_used
      FROM public.ai_usage u WHERE u.household_id = v_household AND u.month = v_month;
    IF v_used + p_cost_micros > p_household_cap_micros THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'household', 'resets_on', v_resets);
    END IF;

    SELECT coalesce(sum(u.cost_micros), 0) INTO v_used
      FROM public.ai_usage u
     WHERE u.month = v_month
       AND NOT EXISTS (SELECT 1 FROM public.ai_cap_exempt e WHERE e.household_id = u.household_id);
    IF v_used + p_cost_micros > p_total_cap_micros THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'everyone', 'resets_on', v_resets);
    END IF;
  END IF;

  INSERT INTO public.ai_usage AS u (household_id, month, endpoint, calls, cost_micros)
  VALUES (v_household, v_month, p_endpoint, 1, p_cost_micros)
  ON CONFLICT (household_id, month, endpoint) DO UPDATE
     SET calls = u.calls + 1, cost_micros = u.cost_micros + EXCLUDED.cost_micros, updated_at = now();

  RETURN jsonb_build_object('allowed', true, 'household_id', v_household, 'month', v_month);
END $$;

-- Correct the tab: p_delta_micros = real cost minus what was reserved.
-- household_id and month come from the reserve, so a call that crosses
-- midnight on the 1st is corrected in the month it was reserved in.
CREATE OR REPLACE FUNCTION public.ai_budget_settle(
  p_household_id uuid,
  p_month        date,
  p_endpoint     text,
  p_delta_micros bigint
) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE public.ai_usage u
     SET cost_micros = greatest(0, u.cost_micros + p_delta_micros), updated_at = now()
   WHERE u.household_id = p_household_id AND u.month = p_month AND u.endpoint = p_endpoint;
$$;

REVOKE ALL ON FUNCTION public.ai_budget_reserve(uuid, text, bigint, bigint, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ai_budget_settle(uuid, date, text, bigint)            FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_budget_reserve(uuid, text, bigint, bigint, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.ai_budget_settle(uuid, date, text, bigint)            TO service_role;

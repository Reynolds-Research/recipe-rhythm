-- =========================================================================
-- Rollback: 20261222000001_ai_monthly_cap
-- Loses only the record of what the AI cost. The deployed app keeps working
-- without it: with these functions gone, AI calls are not capped.
-- =========================================================================
BEGIN;
DROP FUNCTION IF EXISTS public.ai_budget_settle(uuid, date, text, bigint);
DROP FUNCTION IF EXISTS public.ai_budget_reserve(uuid, text, bigint, bigint, bigint);
DROP TABLE IF EXISTS public.ai_cap_exempt;
DROP TABLE IF EXISTS public.ai_usage;
COMMIT;

-- Expect one row: all false.
SELECT to_regclass('public.ai_usage') IS NOT NULL      AS ai_usage_left,
       to_regclass('public.ai_cap_exempt') IS NOT NULL AS ai_cap_exempt_left,
       EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
                 AND proname IN ('ai_budget_reserve', 'ai_budget_settle')) AS functions_left;

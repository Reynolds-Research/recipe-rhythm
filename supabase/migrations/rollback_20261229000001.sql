-- =========================================================================
-- Rollback: 20261229000001_delete_account
-- Removes the function only. Accounts already deleted stay deleted. The
-- deployed app keeps working: Delete account says it couldn't, and nothing
-- is lost.
-- =========================================================================
DROP FUNCTION IF EXISTS public.rr_delete_account(uuid);

-- Expect one row: false.
SELECT to_regprocedure('public.rr_delete_account(uuid)') IS NOT NULL AS function_left;

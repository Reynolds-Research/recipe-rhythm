# Rehearsal kit (preview project only)

PRD-008 D9: every schema or security migration is rehearsed on the **preview** project before
prod — apply → verify → roll back → verify the old state → apply again. Every script here refuses
to run on a project that has any account outside `@example.test`.

The preview project starts nearly empty and prod has drifted from `supabase/migrations/`, so the kit
rebuilds prod's shape from prod's live catalog instead of replaying old migration files.

| Step | Paste into the preview SQL Editor | Expect |
|---|---|---|
| 0a | `00_prod_shape_20261101.sql` | "Success" (rebuilds the kitchen tables; re-runnable to start over) |
| 0b | `01_seed_fake_accounts.sql` | one row: users 4, vault 9, options 4, meals 6, plans 4, items 6, lists 2, list items 3, prefs 3, drafts 2, leftovers 3 |
| 1 | `../migrations/20261101000001_households.sql` as committed | NOTICE "Shared household skipped" |
| 1b | the shared-household block with `her@example.test` / `matt@example.test` | NOTICE "Shared household ready: 2 members." |
| 2 | `../migrations/20261101000002_household_security_rules.sql` | "Success" |
| 3 | `../migrations/verify_20261101000001.sql`, then `verify_20261101000002.sql` | every `pass` = true |
| 4 | `03_write_checks.sql` | every `pass` = true (writes are rolled back) |
| 5 | `../migrations/rollback_20261101000002.sql`, then `rollback_20261101000001.sql` | "Success"; schema + data fingerprint matches step 0b |
| 6 | steps 1, 1b, 2 again, then step 3 | every `pass` = true |

The fingerprint in step 5 is checked read-only through the Supabase connector (a hash of every
column, constraint, index, rule, function body, view, grant and row owner).

## PRD-008 phase 2a — calendar data (2026-11-02)

Starts from the end of the table above (phase 1 applied). `fingerprint_public.sql` hashes the whole
`public` schema (tables, columns, constraints, indexes, rules, function bodies + grants, triggers, views,
table grants) and the kitchen rows; it is read-only and can be pasted in the SQL Editor.

| Step | Run | Expect |
|---|---|---|
| A | `fingerprint_public.sql` | one row — note it |
| 1 | `../migrations/20261102000001_calendar_data.sql` | "Success" |
| 2 | `SELECT public.rr_copy_legacy_plans();` | seed: meals added 6, confirmations added 4 |
| 3 | `../migrations/verify_20261102000001.sql` | 21 checks, every `pass` = true |
| 4 | `04_calendar_checks.sql` | 27 scenarios, every `pass` = true (all undone) |
| 5 | `../migrations/rollback_20261102000001.sql` | one row, all false |
| B | `fingerprint_public.sql` | **identical** to step A; phase 1's `verify_20261101000002.sql` still 37/37 |
| 6 | steps 1 (twice — idempotent), 2, 2 again (all zeros), 3, 4 | as above |

Rehearsed 2026-11-02 from a fresh rebuild (0a → phase 1 → A → 1–6), after the reviewer's fixes: see the PR.

## PRD-008 phase 2b-1 — which days a week shows (2026-11-02)

Starts from the end of the 2a table (calendar data applied). `fingerprint_public.sql` now also hashes
`household_preferences` rows (this migration adds a column there), so take a fresh step A.

| Step | Run | Expect |
|---|---|---|
| A | `fingerprint_public.sql` | one row — note it |
| 1 | `../migrations/20261102000002_week_days.sql` (twice — idempotent) | "Success" both times |
| 2 | `../migrations/verify_20261102000002.sql` | 15 checks, every `pass` = true |
| 3 | `05_week_days_checks.sql` | 15 scenarios, every `pass` = true (all undone) |
| 4 | `../migrations/rollback_20261102000002.sql` | one row, all false |
| B | `fingerprint_public.sql` | **identical** to step A; 2a's `verify_20261102000001.sql` still 21/21 |
| 5 | steps 1, 2, 3 again | as above |

Dry run 2026-11-02 on a local Postgres 16 built from this kit (0a → 0b → phase 1 + 1b → 2a + copy →
A → 1–5): every step as expected, fingerprint identical after rollback. The preview-project run is in the PR.

## PRD-008 phase 2c — switch-over copy (2026-11-06)

No migration. The prod copy skips any old plan whose dates overlap a week already confirmed on the
new screens (she re-planned Nov 1–7 there; copying the old Nov 1–5 plan would double every night).
Only the skipped plan's **dated** meals are skipped; a Maybe in it still copies. Files, in order:

| Step | Run (prod: SQL Editor; preview: connector) | Expect on prod |
|---|---|---|
| a | `06a_switchover_look.sql` (read-only) | exactly 1 row: the Nov 1 – 5 plan, 5 meals, overlapping Nov 1 – 7 |
| b | `06b_switchover_run.sql` (skip + copy, one script) | meals added 21, confirmations added 9, the rest 0 |
| c | `06c_verify_switchover.sql` (read-only, one SELECT) | 9 checks, every `pass` = true; check 9 = 5 / 5 |
| d | `SELECT public.rr_copy_legacy_plans();` after the deploy | all zeros |

Rehearsed on preview 2026-11-06. The preview had been copied already, so the copy state was reset
(copied rows + `rr_legacy_copied` cleared) and prod's situation simulated: a confirmed week Oct 25–31
plus two new-screen meals in a household whose old plan is Oct 26–30 (2 dated meals + 1 Maybe).
a: 1 row (that plan). b: meals added 4 (incl. the Maybe), confirmations added 3. c: 9/9 pass.
Negative control (rolled back): the same copy without the skip fails checks 2, 7 and 8. d: all zeros.
Then the simulation was removed and the preview restored to its earlier state (planned meals 6,
confirmations 4, `rr_legacy_copied` 10).

## Meal shapes — add-on on a planned meal (2026-11-14)

`20261114000001_planned_meals_add_on.sql`: one optional text column + the "changed since confirmed"
trigger also watches it. Before rehearsing, preview was checked against prod (read-only): same
`planned_meals` columns and rules, and the same `rr_mark_week_changed()` body (md5 `8f426aa7…`), so
the rollback's restored body is prod's exact one. `fingerprint_public.sql` now also hashes the
`planned_meals` and `week_confirmations` rows.

| Step | Run | Result on preview, 2026-11-14 |
|---|---|---|
| A | `fingerprint_public.sql` | `7ab78a2d…` / 1178 / `ce785e7b…` |
| 1 | `../migrations/20261114000001_planned_meals_add_on.sql` | Success |
| 2 | `../migrations/verify_20261114000001.sql` | 9/9 PASS (+1 info: 0 add-ons) |
| 3 | `08_add_on_checks.sql` | 16/16 pass (all undone) |
| 4 | `../migrations/rollback_20261114000001.sql` | false, false; trigger body md5 back to `8f426aa7…` |
| B | `fingerprint_public.sql` | **identical** to A |
| 5 | step 1 twice (idempotent), then a column/rule/trigger check | 1 column, 1 rule, trigger watches `add_on` |

For prod (Matt, SQL Editor): run step 1, then step 2 — expect 9 PASS + 1 info. Then merge the PR.

## Who's ready — `week_ready` + `week_changes` (2026-12-05)

`20261205000001_week_ready.sql`: the "I'm done picking" sheet, the change notes (written only by two
new triggers on `planned_meals`) and the Realtime publication. Before rehearsing, preview was checked
against prod (read-only): same `planned_meals` and `cook_nights` columns, triggers and
`rr_mark_week_changed()` body, the same membership helper, and an empty `supabase_realtime`
publication on both. `fingerprint_public.sql` now also hashes the publication's tables and the
`cook_nights` rows.

| Step | Run | Result on preview, 2026-12-05 |
|---|---|---|
| A | `fingerprint_public.sql` | `857b0880…` / 1180 / `b1db8f84…` |
| 1 | `../migrations/20261205000001_week_ready.sql` | Success |
| 2 | `../migrations/verify_20261205000001.sql` | 11/11 pass |
| 3 | `09_week_ready_checks.sql` | 24/24 pass (all undone) |
| 4 | `../migrations/rollback_20261205000001.sql` | false, false, false, 0 |
| B | `fingerprint_public.sql` | **identical** to A |
| 5 | step 1 again | Success; 5 tables in the publication |

Applied on prod by Matt 2026-12-05; checked read-only the same day (tables, rules, triggers, grants and the publication match preview; `rr_week_change_after()` body identical, md5 `7c39986f…`).

## Monthly AI cap — `ai_usage` + `ai_cap_exempt` (2026-12-22)

`20261222000001_ai_monthly_cap.sql`: the AI tab and the two functions the API server uses (ADR-006).
Before rehearsing, preview was checked against prod (read-only): same `households` and
`household_members` columns, exactly one "Our kitchen" with 2 members on both, neither table there yet.

| Step | Run | Result on preview, 2026-12-22 |
|---|---|---|
| A | `fingerprint_public.sql` | `ae653b84…` / 1262 / `b1db8f84…` |
| 1 | `../migrations/20261222000001_ai_monthly_cap.sql` | Success |
| 2 | `../migrations/verify_20261222000001.sql` | 7/7 pass |
| 3 | `10_ai_cap_checks.sql` | 20/20 pass (all undone) |
| 4 | `../migrations/rollback_20261222000001.sql` | false, false, false |
| B | `fingerprint_public.sql` | **identical** to A |
| 5 | step 1 again | Success; 1 exempt household, 2 functions |

One verify check (one at a time) and one scenario (last month's $20) were added after the review and run
on preview on their own, after step 5; the counts above include them.

Running step 1 twice in a row, and 60 calls at the same moment (20 allowed, 40 refused, $2.00 on the
tab), were checked on a throwaway local Postgres 16.

Applied on prod by Matt 2026-12-22; checked read-only 2026-12-28 (verify 7/7; real AI calls recorded).

## Delete my account — `rr_delete_account` (2026-12-28)

`20261229000001_delete_account.sql`: one function, server only (PRD-010 2.2). Before rehearsing, preview was
checked against prod (read-only): the same 25 tables and views, 215 columns, 43 links between tables and the
same 17 columns naming an account.

| Step | Run | Result on preview, 2026-12-28 |
|---|---|---|
| A | `fingerprint_public.sql` | `f4d3e035…` / 1313 / `b41c5354…` |
| 1 | `../migrations/20261229000001_delete_account.sql` | Success |
| 2 | `../migrations/verify_20261229000001.sql` | 4/4 pass |
| 3 | `12_delete_account_checks.sql` | 16/16 ok, then both refused (all undone). Run again after the review added the grocery list and meal: 16/16 |
| 4 | `../migrations/rollback_20261229000001.sql` | function gone |
| B | `fingerprint_public.sql` | **identical** to A |
| 5 | step 1 again | Success; the function's body matches the file (md5 `e7d6d6eb…`) |

For prod (Matt, SQL Editor): run step 1, then step 2 — expect 4 passes. Then merge the PR.

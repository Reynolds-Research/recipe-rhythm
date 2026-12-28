# Recipe Rhythm — Database Schema

_This document is the in-repo reference for the Supabase database backing
Recipe Rhythm. The audit-aware sections (RLS status) are filled in by
running the queries in [`supabase/audits/`](../supabase/audits/README.md)
and transcribing the results here._

## Row Level Security Status

> **How to refresh this section:** run
> [`supabase/audits/c3_rls_verification.sql`](../supabase/audits/c3_rls_verification.sql)
> in the Supabase SQL Editor, then replace each `TBD` below with the
> observed value and update the _Last verified_ date.

_Last verified: **2026-04-19** via [`supabase/audits/c3_rls_verification.sql`](../supabase/audits/c3_rls_verification.sql). Updates since previous verification: `meal_plan_items` table added with full owner-scoped RLS via [ADR-001 Phase 1 migration](../supabase/migrations/20260418000001_planning_periods_schema.sql); `meal_plans` extended with `period_start`/`period_end`/`finalized_at` columns + an EXCLUDE constraint preventing per-user period overlap. `meals` and `vault` were remediated 2026-04-18 via [`c3_rls_remediation_meals_vault.sql`](../supabase/audits/c3_rls_remediation_meals_vault.sql)._

> **PRD-008 phase 1 (household) — once `20261101000001` + `20261101000002` are applied, the
> owner-only rules in the table below are replaced.** Every kitchen table (`vault`, `vault_options`,
> `meals`, `meal_plans`, `meal_plan_items`, `grocery_lists`, `household_preferences`, `plan_drafts`)
> then has four rules named `<table>_{select,insert,update,delete}_household`, role `authenticated`:
> read / update / delete when `public.is_household_member(household_id)`; insert additionally requires
> `user_id = auth.uid()`. `grocery_list_items` checks its parent list's household. The anon share-link
> rules are unchanged. `current_leftovers` becomes `security_invoker` with no anon grant (before this it
> ran with its owner's rights and skipped every rule). See **Households** below. Applied to prod
> 2026-11-01 (PR #208).

### Tables (`public` schema)

| Table | RLS Enabled | SELECT policy | INSERT policy | UPDATE policy | DELETE policy | Notes |
|---|---|---|---|---|---|---|
| `meals` | ✅ true | ✅ `meals_select_own` — `USING (auth.uid() = user_id)`, role `authenticated` | ✅ `meals_insert_own` — `WITH CHECK (auth.uid() = user_id)` | ✅ `meals_update_own` — USING + WITH CHECK both `(auth.uid() = user_id)` | ✅ `meals_delete_own` — `USING (auth.uid() = user_id)` | Remediated 2026-04-18 via `c3_rls_remediation_meals_vault.sql`. Confirmed via Query 2. |
| `vault` | ✅ true | ✅ `vault_select_own` — `USING (auth.uid() = user_id)`, role `authenticated` | ✅ `vault_insert_own` — `WITH CHECK (auth.uid() = user_id)` | ✅ `vault_update_own` — USING + WITH CHECK both `(auth.uid() = user_id)` | ✅ `vault_delete_own` — `USING (auth.uid() = user_id)` | Remediated 2026-04-18. Confirmed via Query 2. |
| `meal_plans` | ✅ true | ✅ `Users can manage own meal plans` (FOR ALL) — `USING (user_id = auth.uid())`, role `public` | ✅ same policy (FOR ALL) — `WITH CHECK (user_id = auth.uid())` | ✅ same policy | ✅ same policy | Pre-existing, single `FOR ALL` policy. Functionally correct — `auth.uid()` is `NULL` for the `anon` role so even with `TO public` anonymous traffic matches nothing. Minor hardening option: recreate with `TO authenticated` for consistency with the other two tables. Non-urgent. Hardening SQL prepared (not yet run): [`c3_remediation_meal_plans_role.sql`](../supabase/audits/c3_remediation_meal_plans_role.sql) replaces the single `FOR ALL / TO public` policy with four per-operation `TO authenticated` policies matching meals/vault. **Also has the `meal_plans_no_period_overlap` EXCLUDE constraint** (added 2026-04-19 via ADR-001 Phase 1) preventing per-user period overlap. |
| `meal_plan_items` | ✅ true | ✅ `meal_plan_items_select_own` — `USING (auth.uid() = user_id)` | ✅ `meal_plan_items_insert_own` — `WITH CHECK (auth.uid() = user_id)` | ✅ `meal_plan_items_update_own` — USING + WITH CHECK both `(auth.uid() = user_id)` | ✅ `meal_plan_items_delete_own` — `USING (auth.uid() = user_id)` | Added 2026-04-19 via [ADR-001 Phase 1 migration](../supabase/migrations/20260418000001_planning_periods_schema.sql). Mirrors the `meals`/`vault` policy pattern. Child of `meal_plans` (FK with `ON DELETE CASCADE`); deleting a meal_plans row automatically removes its items. |
| `household_preferences` | ✅ true | ✅ `household_preferences_select_own` — `USING (auth.uid() = user_id)`, role `authenticated` | ✅ `household_preferences_insert_own` — `WITH CHECK (auth.uid() = user_id)` | ✅ `household_preferences_update_own` — USING + WITH CHECK both `(auth.uid() = user_id)` | ✅ `household_preferences_delete_own` — `USING (auth.uid() = user_id)` | Added 2026-04-27 via [PRD-002 P0.1 migration](../supabase/migrations/20260427000003_household_preferences.sql). Mirrors the `meal_plan_items` policy pattern. RLS-enabled; per-operation policies. The Row-Level-Security Status header above was last live-verified 2026-04-19 — re-run [`supabase/audits/c3_rls_verification.sql`](../supabase/audits/c3_rls_verification.sql) when convenient to refresh. |
| `grocery_lists` | ✅ true | ✅ `grocery_lists_select_own` — `USING (auth.uid() = user_id)`, role `authenticated`; PLUS `grocery_lists_public_share` — `USING (share_token IS NOT NULL)`, role `anon` | ✅ `grocery_lists_insert_own` — `WITH CHECK (auth.uid() = user_id)` | ✅ `grocery_lists_update_own` — USING + WITH CHECK both `(auth.uid() = user_id)` | ✅ `grocery_lists_delete_own` — `USING (auth.uid() = user_id)` | Added 2026-05-02 via [PRD-003 P0.1 migration](../supabase/migrations/20260502000001_grocery_lists_schema.sql). Owner-scoped per-operation policies (role `authenticated`) + a public share SELECT policy (role `anon`, `USING (share_token IS NOT NULL)`). The anon policy is a no-op until Phase 3 populates `share_token`. |
| `grocery_list_items` | ✅ true | ✅ `grocery_list_items_select_own` — join via `list_id → grocery_lists.user_id`, role `authenticated`; PLUS `grocery_list_items_public_share` — join via `list_id → grocery_lists.share_token IS NOT NULL`, role `anon` | ✅ `grocery_list_items_insert_own` — join-based WITH CHECK | ✅ `grocery_list_items_update_own` — join-based USING + WITH CHECK | ✅ `grocery_list_items_delete_own` — join-based USING | Added 2026-05-02 via [PRD-003 P0.1 migration](../supabase/migrations/20260502000001_grocery_lists_schema.sql). No `user_id` column — ownership derived by subquery joining to `grocery_lists`. |
| `ingredient_classifications_cache` | ✅ true | ✅ `ingredient_classifications_cache_select_all` — `USING (true)`, roles `authenticated, anon` | ❌ no policy (service-role-only writes; anon/authenticated INSERT blocked by design) | ❌ no policy (service-role-only) | ❌ no policy (service-role-only) | Added 2026-05-06 via [ADR-004 migration](../supabase/migrations/20260506000003_ai_response_caches.sql). **Cross-user shared cache** — non-sensitive AI classifications (recipe + ingredient → essentiality). Open SELECT is intentional. The deliberate absence of write policies enforces the security boundary: only the API server (using `SUPABASE_SERVICE_ROLE_KEY`, which bypasses RLS) can write. Anyone with the public anon key can read but cannot poison the cache. |
| `meal_name_normalizations_cache` | ✅ true | ✅ `meal_name_normalizations_cache_select_all` — `USING (true)`, roles `authenticated, anon` | ❌ no policy (service-role-only writes) | ❌ no policy (service-role-only) | ❌ no policy (service-role-only) | Added 2026-05-06 via [ADR-004 migration](../supabase/migrations/20260506000003_ai_response_caches.sql). Same security model as `ingredient_classifications_cache`. Stores normalized user-input → AI-corrected meal name pairs. |
| `api_rate_limits` | ✅ true | ❌ no policy (service-role only) | ❌ no policy (service-role only) | ❌ no policy (service-role only) | ❌ no policy (service-role only) | Added 2026-05-30 via [PRD-001 P1.6 migration](../supabase/migrations/20260530000001_api_rate_limits.sql). Tracks per-user API request counts by (user_id, endpoint, window_start). Written exclusively by the API server via service-role key using the `increment_api_rate_limit` RPC. No client-facing policies — default-deny for all non-service roles. PK: `(user_id, endpoint, window_start)`. FK: `user_id → auth.users(id) ON DELETE CASCADE`. |
| `ai_usage` | ✅ true | ❌ no policy (service-role only) | ❌ no policy (service-role only) | ❌ no policy (service-role only) | ❌ no policy (service-role only) | Added 2026-12-22 via [ADR-006 migration](../supabase/migrations/20261222000001_ai_monthly_cap.sql). What each household's AI cost, per month and endpoint. Table grants also revoked from `anon` and `authenticated`. |
| `ai_cap_exempt` | ✅ true | ❌ no policy (service-role only) | ❌ no policy (service-role only) | ❌ no policy (service-role only) | ❌ no policy (service-role only) | Same migration. Households the AI limits don't apply to ("Our kitchen"). |
| `plan_drafts` | ✅ true | ✅ `plan_drafts_select_own` — `USING (auth.uid() = user_id)`, role `authenticated` | ✅ `plan_drafts_insert_own` — `WITH CHECK (auth.uid() = user_id)` | ✅ `plan_drafts_update_own` — USING + WITH CHECK both `(auth.uid() = user_id)` | ✅ `plan_drafts_delete_own` — `USING (auth.uid() = user_id)` | Added 2026-10-31 via [P2-6 migration](../supabase/migrations/20261031000001_plan_drafts.sql). One row per user: the pre-serve plan draft, synced across devices. Applied to prod 2026-11-01 (live-verified: 4 columns, RLS on, 4 owner policies). |
| `profiles` | ❌ **false — but empty (0 rows)** | N/A (RLS off) | N/A (RLS off) | N/A (RLS off) | N/A (RLS off) | Not referenced anywhere in `src/` and contains 0 rows. Confirmed as a starter-template remnant. Recommended action: drop the table — see [`supabase/audits/c3_remediation_drop_profiles.sql`](../supabase/audits/c3_remediation_drop_profiles.sql). |

Legend for each policy column: write either the policy name (if present)
or one of `❌ missing`, `⚠️ overly-permissive` (e.g. `USING (true)`), or
`✅ auth.uid() = user_id` for the standard pattern. If RLS is disabled on
the table, mark every policy column as `N/A (RLS off)` and treat the row
as a **P0 finding**.

### Storage buckets

| Bucket | Public? | SELECT policy | INSERT policy | UPDATE policy | DELETE policy | Notes |
|---|---|---|---|---|---|---|
| `recipe_images` | ✅ `public = true` | ✅ implicit via bucket-public flag (any URL is world-readable) | ⚠️ `Allow Authenticated Uploads g90qbt_0` — `WITH CHECK (bucket_id = 'recipe_images')`. Any signed-in user can upload anywhere in the bucket; no per-user folder scoping. | ❌ no policy (blocked except for service role) | ❌ no policy (blocked except for service role) | Used by `src/pages/Vault/useVault.js` (post-P0.9 decomposition; was previously `Vault.jsx`), which uploads to bucket root as `recipe-<timestamp>.jpg` and renders via `getPublicUrl`. Acceptable for the current single-user deployment. Before onboarding a second user: (a) change the upload path in `useVault.js` to `${userId}/recipe-<ts>.jpg`, (b) migrate existing objects into per-user folders, (c) apply Template B1 in `c3_rls_remediation_templates.sql`, (d) consider flipping the bucket to `public = false` + signed URLs if image URLs should not be world-guessable. |

## Households (PRD-008 phase 1)

The household owns the kitchen; `user_id` on a kitchen row means "who added it" (PRD-008 D5).

- **`public.households`** — `id uuid PK`, `name text`, `created_for uuid → auth.users ON DELETE SET NULL`
  (the account a solo household was made for; unique when set), `created_at`, **`look text NOT NULL DEFAULT
  'recipe-rhythm'`** (added 2026-12-28: which look the household gets, `'recipe-rhythm'` or `'for-my-wife'`, CHECK
  `households_look_valid`; what each contains is in `src/lib/looks.js`; no client writes). Fixed row
  `00000000-0000-4000-8000-000000000000` = "Unowned legacy rows" (no members; holds rows with no or a
  deleted owner — 34 vault rows (18 with no owner, 16 whose account was deleted) + 27 meals on prod, 2026-11-01).
- **`public.household_members`** — `(household_id, user_id)` PK, **`UNIQUE (user_id)`: one household per
  account**, `joined_at`, **`display_name text`** (added 2026-11-08, phase 3a: the name the other member sees,
  e.g. "Matt's night"; 1–30 characters, trimmed, or NULL; CHECK `household_members_display_name_valid`).
  Members can read their household and its member list; no client writes — a name is changed only through
  `rr_set_my_display_name(text)` (SECURITY DEFINER, `search_path = ''`, authenticated only), which updates the
  caller's own row; blank clears it.
- **`household_id uuid NOT NULL DEFAULT public.current_household_id()`** + FK + index on all eight
  kitchen tables. The default means inserts that leave it out land in the caller's household.
- Per-household uniqueness: `household_preferences` PK `(household_id)`; `vault_options` PK
  `(household_id, category, value)`; `meal_plans_no_period_overlap` on `household_id`;
  `grocery_lists_household_plan_idx` unique `(household_id, meal_plan_id)`. **`plan_drafts` keeps PK
  `(user_id)`** — one draft per person until phase 4 retires the table.
- Helpers (SECURITY DEFINER, `search_path = ''`, not executable by anon): `is_household_member(uuid)`,
  `current_household_id()`. Sign-up trigger `on_auth_user_created_household` (AFTER INSERT on
  `auth.users`) → `handle_new_user_household()` gives every new account a solo household.
- Setup: every account gets a solo household; the shared household is made by moving Matt's membership
  into his wife's household (renamed "Our kitchen"). His previous rows stay in his old solo household,
  which has no members (kept, not merged — PRD-008 non-goal 6).
- `vault_fuzzy_match(p_user_id, …)` keeps its signature and searches that user's household.

## Tables — column reference

These column lists are reconstructed from application code and are a best
effort until the live schema is dumped. Confirm against
`information_schema.columns` when updating.

### `public.meals`
Old meal log. Nothing writes to it since the Log screen was removed (PRD-009 phase 2); its rows still count as history for suggestions and "Last cooked".

| Column | Type (inferred) | Notes |
|---|---|---|
| `id` | `uuid` / `bigint` | PK (assumed). |
| `user_id` | `uuid` | References `auth.users(id)`. Used as the RLS key. |
| `name` | `text` | Meal name entered via voice/text. |
| `vault_id` | `uuid` nullable | **Added PRD-001 Phase 1 (P0.1).** References `vault(id)` `ON DELETE SET NULL`. NULL when no match was found at log time, or when the linked vault row was later deleted. Drives frequency/recency scoring in `src/lib/recommendations.js`. Indexed via `(user_id, vault_id)` (`meals_user_vault_idx`). |
| `notes` | `text` nullable | Free-text note attached to a meal log (e.g. "more lime next time"). Was written by the Log screen (removed in PRD-009 phase 2) and copied onto the vault row when the user promotes the meal via Save-to-Cookbook. Existence confirmed against `information_schema.columns` on 2026-04-25. |
| `eaten_on` | `date` | Written as `new Date().toISOString().split('T')[0]` — see AUDIT U8 for the timezone caveat. |
| `created_at` | `timestamptz` | Assumed default `now()`. |

### `public.vault`
Derived from `src/pages/Vault/useVault.js` (the inserts at lines ~177 and ~204; line numbers drift, prefer grep `from('vault').insert`). Enum-shaped column values come from `src/lib/constants.js` (the canonical option lists post-P0.6).

| Column | Type (inferred) | Notes |
|---|---|---|
| `id` | `uuid` / `bigint` | PK. |
| `user_id` | `uuid` | References `auth.users(id)`. |
| `name` | `text` | Recipe name. |
| `image_url` | `text` nullable | Public URL from the `recipe_images` bucket. |
| `cuisine_type` | `text` nullable | Enum-like — see `src/lib/constants.js` (`CUISINE_OPTIONS`, single source of truth post-P0.6). User-added custom values persist in `public.vault_options` (post-P0.7). |
| `flavor_profile` | `text` nullable | |
| `notes` | `text` nullable | |
| `recipe_url` | `text` nullable | |
| `is_wildcard` | `bool` | |
| `auto_completed` | `bool` | |
| `proteins` | `text[]` nullable | |
| `cooking_method` | `text` nullable | |
| `main_carb` | `text` nullable | |
| `dietary_tags` | `text[]` nullable | |
| `dairy_components` | `text[]` nullable | |
| `vegetables` | `text[]` nullable | |
| `fruits` | `text[]` nullable | |
| `family_rating` | `smallint` nullable | **Added 2026-04-26** via [PRD-001 P1.1 migration](../supabase/migrations/20260426000003_vault_family_rating.sql). 1–5 household rating; `NULL` = unrated. CHECK constraint enforces `family_rating IS NULL OR family_rating BETWEEN 1 AND 5`. Drives the "family hits" ranking signal that PRD-002 (Meal Planning) will consume. |
| `prep_time_minutes` | `int` nullable | **Added 2026-04-27** via [PRD-002 Phase 2 migration](../supabase/migrations/20260427000001_vault_prep_time.sql). Estimated minutes of active prep + cook time. `NULL` = unknown. CHECK constraint: `prep_time_minutes IS NULL OR prep_time_minutes > 0`. Written by the recipe-add form via the `PREP_TIME_BUCKETS` chip picker (storedValue per bucket: 15 / 30 / 60 / 90; round-trip via `bucketForMinutes` in [`src/lib/constants.js`](../src/lib/constants.js)) or by the `analyzeRecipe` AI when it can estimate from the source — manual chip selections always win over the AI estimate. Drives the prep-time badge in BrainstormMode and (paired with `household_preferences` in Phase 3) the prep-time scoring penalty in `src/lib/recommendations.js`. |
| `ingredients_classified` | `jsonb` nullable | **Added 2026-04-28** via [PRD-004 Phase A migration](../supabase/migrations/20260428000001_vault_ingredients_classified.sql). AI-classified essentiality of the recipe's ingredients per [ADR-002](../adr/ADR-002-ingredient-classification.md). Shape: `[{name: string, essentiality: 'essential' \| 'omittable', source: 'ai' \| 'user'}, ...]`. `NULL` = not yet classified. Populated by [`scripts/backfill-ingredients-classification.js`](../scripts/backfill-ingredients-classification.js) (one-time bulk pass calling `/api/classify-ingredients`, Haiku 4.5) for existing rows; Phase C P0.8 will wire `/api/analyze-recipe` to classify on save. Phase A is foundation only — `passesPreferences` continues using the substring-match path until Phase C P0.7 flips it. RLS: existing owner-scoped vault policies cover the column (no policy changes needed). |
| `ingredients_structured` | `jsonb` nullable | **Added 2026-05-03** via [PRD-006 P0.1 migration](../supabase/migrations/20260503000001_structured_ingredients_and_household.sql). AI-parsed ingredient list. `NULL` = not yet parsed or parse failed (backfill in Bite β; re-parse on edit in Bite γ). Shape: `[{name: string, quantity: string\|null, unit: string\|null, notes: string\|null}]`. **`ingredients_structured` is AI-populated; the human-readable `ingredients text[]` remains the source of truth** and triggers a reparse when edited (PRD-006 P0.7, Bite γ). Populated by `/api/analyze-recipe` (Sonnet 4.6) on new recipe saves. Existing vault RLS policies cover this column — no policy changes needed. |
| `ingredients_source` | `text` nullable | **Added 2026-11-05** via [`20261105000001_vault_ingredients_source.sql`](../supabase/migrations/20261105000001_vault_ingredients_source.sql). Where `ingredients_structured` came from: `'screenshot'` (read from her screenshots of the real recipe — the AI copies, never estimates) or `'estimated'` (AI guess from the name and tags; it can't open links). `NULL` = unknown (every recipe saved before this column). **Since 2026-11-07** ([`20261107000001_vault_ingredients_source_page.sql`](../supabase/migrations/20261107000001_vault_ingredients_source_page.sql)) also `'page'`: read from the recipe page at `recipe_url` (the server opens the link; the AI copies the list). CHECK `vault_ingredients_source_valid`. An estimate never overwrites a `'screenshot'` or `'page'` list; a page list never overwrites screenshots (`src/lib/recipeIngredients.js`). Undo: [`rollback_20261105000001.sql`](../supabase/migrations/rollback_20261105000001.sql), and for `'page'` [`rollback_20261107000001.sql`](../supabase/migrations/rollback_20261107000001.sql). |
| `servings` | `int` nullable | **Added 2026-05-03** via [PRD-006 P0.1 migration](../supabase/migrations/20260503000001_structured_ingredients_and_household.sql). AI-extracted recipe yield (number of portions). `NULL` = AI could not infer from the recipe text; callers fall back to `household_preferences.adults` (wired in PRD-006 Bite γ) or the hardcoded default of 4 (Bite α). Populated by `/api/analyze-recipe`; `servings_inferred: bool` in the response indicates whether the AI supplied the value or the endpoint fell back. Existing vault RLS policies cover this column. |
| `deleted_at` | `timestamptz` nullable | **Added 2026-04-26** via [PRD-001 Phase 2 Step 1 migration](../supabase/migrations/20260426000001_vault_soft_delete.sql). Soft-delete timestamp. `NULL` = active recipe; non-`NULL` = deleted (preserved so historical references in `meals.vault_id` and `meal_plan_items.vault_id` continue to resolve). All client-side Vault SELECTs filter `WHERE deleted_at IS NULL`; the `vault_fuzzy_match` RPC was updated in the same migration to apply the same filter server-side. Indexed via the partial index `vault_user_active_idx`. |
| `created_at` | `timestamptz` | Assumed default `now()`. |

### `public.vault_options`
**Added 2026-04-26** via [PRD-001 Phase 2 Step 3 migration](../supabase/migrations/20260426000002_vault_options_table.sql). One row per (user, category, value) custom chip-picker tag. Backs `src/lib/vaultOptions.js`; replaces the previous per-device `vault_extra_*` localStorage scheme used by `Vault.jsx`'s ChipPicker. Built-in option lists still live in [`src/lib/constants.js`](../src/lib/constants.js); this table holds only the user's custom additions on top of those.

| Column | Type | Notes |
|---|---|---|
| `user_id` | `uuid` NOT NULL | References `auth.users(id)` `ON DELETE CASCADE`. RLS key. |
| `category` | `text` NOT NULL | One of the nine canonical categories enforced by a CHECK constraint: `cuisine_type`, `flavor_profile`, `proteins`, `cooking_method`, `main_carb`, `dietary_tags`, `dairy_components`, `vegetables`, `fruits`. Mirrors the export list in `src/lib/constants.js`. Note the rename: the legacy localStorage suffix was `dairy`; the canonical category here is `dairy_components`. |
| `value` | `text` NOT NULL | The user's custom tag value. Trimmed by `addVaultOption` before insert; empty strings rejected. |
| `created_at` | `timestamptz` NOT NULL | Default `now()`. |

**Primary key:** composite `(user_id, category, value)` — same value for the same user/category is a no-op upsert. `addVaultOption` uses `onConflict: 'user_id,category,value'` so the migration helper can re-import idempotently.

**RLS:** four owner-scoped policies set in the migration — `vault_options_select_own`, `vault_options_insert_own`, `vault_options_update_own`, `vault_options_delete_own` — all keyed on `auth.uid() = user_id`. Mirrors the `meals` / `vault` / `meal_plan_items` pattern. The Row-Level-Security Status table at the top of this doc was last live-verified 2026-04-19 and does not yet list this table — re-run [`supabase/audits/c3_rls_verification.sql`](../supabase/audits/c3_rls_verification.sql) when convenient to refresh.

### `public.profiles`
**Not referenced in `src/`. Confirmed 0 rows on 2026-04-18.** Starter-template
remnant. Recommended: drop it — see
[`c3_remediation_drop_profiles.sql`](../supabase/audits/c3_remediation_drop_profiles.sql).

### `public.meal_plans`
Derived from `src/pages/BrainstormMode.jsx:274,435` and the [ADR-001 Phase 1 migration](../supabase/migrations/20260418000001_planning_periods_schema.sql).

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK (default `gen_random_uuid()`). |
| `user_id` | `uuid` | References `auth.users(id)`. RLS key. |
| `period_start` | `date` nullable | **Added ADR-001 Phase 1.** Inclusive start of the planning period. Nullable during soft migration; new rows must set it. |
| `period_end` | `date` nullable | **Added ADR-001 Phase 1.** Inclusive end of the planning period. Nullable during soft migration; new rows must set it. |
| `finalized_at` | `timestamptz` nullable | **Added ADR-001 Phase 1 (Q2 resolution).** When the user locked in the period via end-of-period review. NULL = active or ended-but-not-reviewed. Backfilled rows got `served_at` (treated as historical finalized). |
| `served_at` | `timestamptz` | Pre-existing. When the user clicked "Serve" — this was the implicit "this week" anchor before period_start/end were added. Still written by the current `handleServe` flow until ADR Phase 3 lands. |
| `week_label` | `text` | ⚠️ **Deprecated by ADR-001.** Display string like `"Sun–Thu"`. Will be dropped in ADR Phase 7 cleanup. |
| `days` | `text[]` / `jsonb` | ⚠️ **Deprecated by ADR-001.** Weekday strings like `['Sun','Mon','Tue','Wed','Thu']` — NOT real dates. Replaced by `meal_plan_items.scheduled_date`. Will be dropped in ADR Phase 7. |
| `items` | `jsonb` | ⚠️ **Deprecated by ADR-001.** Array of `{day, name, vault_id, is_wildcard, source_url}`. Replaced by the normalized `meal_plan_items` table. Backfill on 2026-04-19 unpacked existing rows into `meal_plan_items` and marked them `cooked = true`. Will be dropped in ADR Phase 7. |
| `served_feedback` | `text` nullable | **Added PRD-002 P1.2.** User sentiment captured via the serve confirmation sheet. Allowed: `'positive'`, `'negative'`, or NULL (no feedback given). Enforced by `meal_plans_served_feedback_check`. |
| `created_at` | `timestamptz` | Default `now()` (assumed). |

**Constraint:** `meal_plans_no_period_overlap` — `EXCLUDE USING gist (user_id WITH =, daterange(period_start, period_end, '[]') WITH &&) WHERE (period_start IS NOT NULL AND period_end IS NOT NULL)`. Prevents two periods belonging to the same user from overlapping. Requires the `btree_gist` extension (also added by the migration).

### `public.meal_plan_items`
**Added 2026-04-19** via [ADR-001 Phase 1 migration](../supabase/migrations/20260418000001_planning_periods_schema.sql). One row per scheduled meal within a planning period. Replaces the old `meal_plans.items` jsonb. Cooked tracking, leftovers, and roll-forward all key off this table.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK (default `gen_random_uuid()`). |
| `user_id` | `uuid` | References `auth.users(id)` `ON DELETE CASCADE`. RLS key. Denormalized from `meal_plan_id → meal_plans.user_id` to keep RLS policies simple and fast. |
| `meal_plan_id` | `uuid` | References `meal_plans(id)` `ON DELETE CASCADE`. Deleting a meal_plan removes all its items. |
| `scheduled_date` | `date` nullable | The actual calendar date the meal is on. Replaces the weekday-string mapping in the legacy `items` jsonb. Indexed via `(user_id, scheduled_date)`. **Made nullable 2026-04-27** via [PRD-002 P0.6 migration](../supabase/migrations/20260427000002_meal_plan_items_shortlist.sql) — a NULL `scheduled_date` represents a "Maybe" / shortlist row. The `meal_plan_items_scheduled_xor_shortlisted` CHECK below pairs nullability with `is_shortlisted`. |
| `position` | `int` | Order within the day (default 0). For future use if multiple meals per day are supported. |
| `vault_id` | `uuid` nullable | References `vault(id)` `ON DELETE SET NULL`. If the vault recipe is deleted, the meal_plan_item keeps its `name` snapshot but loses the FK. |
| `name` | `text` | Denormalized snapshot of the recipe name at scheduling time. Survives vault recipe deletion/edit. |
| `is_wildcard` | `bool` | Default false. |
| `source_url` | `text` nullable | Recipe URL (often present for wildcards). |
| `cooked` | `bool` | Default false. Set to true when the user marks the item cooked during end-of-period review (ADR Phase 4) or mid-period via cooked-toggle. |
| `cooked_at` | `timestamptz` nullable | Set when `cooked` flips to true. Useful for stats. Backfilled rows from the historical `items` jsonb got `served_at` here. |
| `is_shortlisted` | `bool` | **Added 2026-04-27** via [PRD-002 P0.6 migration](../supabase/migrations/20260427000002_meal_plan_items_shortlist.sql). Default `false`. `TRUE` = the row is a "Maybe" / shortlist entry the user is considering for the active period but hasn't committed to a day yet (in which case `scheduled_date` is `NULL`). `FALSE` = the row is scheduled to a specific calendar date. The two states are mutually exclusive and exhaustive — see the `meal_plan_items_scheduled_xor_shortlisted` CHECK below. |
| `created_at` | `timestamptz` | Default `now()`. |

**Constraint:** `meal_plan_items_scheduled_xor_shortlisted` — `CHECK ((scheduled_date IS NULL) = is_shortlisted)`. Biconditional: a row is either scheduled (`scheduled_date` set, `is_shortlisted = false`) OR shortlisted (`scheduled_date IS NULL`, `is_shortlisted = true`), never both, never neither. Added 2026-04-27 via [PRD-002 P0.6 migration](../supabase/migrations/20260427000002_meal_plan_items_shortlist.sql).

**Indexes:**
- `meal_plan_items_user_scheduled_idx` on `(user_id, scheduled_date)` — supports calendar/timeline queries
- `meal_plan_items_meal_plan_id_idx` on `(meal_plan_id)` — supports loading all items for a plan
- `meal_plan_items_user_cooked_idx` on `(user_id, cooked)` — supports the leftover query
- `meal_plan_items_user_shortlist_idx` on `(user_id, meal_plan_id) WHERE is_shortlisted = true` — partial index supporting the Brainstorm "Maybe" tab query (added 2026-04-27)

### `public.household_preferences`
**Added 2026-04-27** via [PRD-002 P0.1 migration](../supabase/migrations/20260427000003_household_preferences.sql). One row per user holding meal-planning preferences. Drives the hard-filter in [`src/lib/recommendations.js`](../src/lib/recommendations.js) (P0.3, separate PR) and the settings page in BrainstormMode (P0.2, separate PR). NO auto-create on signup — the absence of a row means "no preferences set yet"; the data-layer helper [`src/lib/preferences.js`](../src/lib/preferences.js) returns a defaults object in that case. The row is lazily upserted by the settings UI the first time the user saves any preference.

| Column | Type | Notes |
|---|---|---|
| `user_id` | `uuid` NOT NULL | PRIMARY KEY. References `auth.users(id)` `ON DELETE CASCADE`. RLS key. One row per user — no surrogate id needed. |
| `dietary_restrictions` | `text[]` NOT NULL DEFAULT `'{}'` | Array of `DIETARY_RESTRICTIONS` ids (case-sensitive) from [`src/lib/constants.js`](../src/lib/constants.js), e.g. `{vegetarian,gluten-free}`. **No DB-level CHECK enum** — vocabulary lives in `constants.js` so adding a new option does not require a migration. App-level validation in [`src/lib/preferences.js`](../src/lib/preferences.js) (`upsertPreferences`) rejects unknown ids before write. |
| `excluded_ingredients` | `text[]` NOT NULL DEFAULT `'{}'` | Array of free-text ingredient strings the user wants excluded (e.g. `{cilantro,olives}`). Normalized in `preferences.js` before write: trim + lowercase + dedupe. No app-side vocabulary check. |
| `excluded_cuisines` | `text[]` NOT NULL DEFAULT `'{}'` | Array of `CUISINE_OPTIONS` values (case-sensitive) from `constants.js`, e.g. `{Indian,Thai}`. App-level validation rejects unknown cuisines before write — same pattern as `dietary_restrictions`. |
| `max_prep_time_minutes` | `integer` nullable | Max prep time the user wants for recommendations. **`NULL` means "use the app default"** — the recommender (`src/lib/recommendations.js`) falls back to `DEFAULT_MAX_PREP_TIME_MINUTES` (90) when this is null. This table is dumb storage; the helper does NOT apply any default on read. CHECK constraint enforces `max_prep_time_minutes IS NULL OR max_prep_time_minutes > 0`. |
| `adults` | `int` NOT NULL DEFAULT `2` | **Added 2026-05-03** via [PRD-006 P0.1 migration](../supabase/migrations/20260503000001_structured_ingredients_and_household.sql). Number of adults in the household. Drives the default serving-size multiplier for grocery list scaling (PRD-006 Bite γ). CHECK constraint `household_prefs_eater_counts_chk` enforces `>= 1`. The settings UI to edit this value ships in PRD-006 Bite β. |
| `children` | `int` NOT NULL DEFAULT `0` | **Added 2026-05-03** via [PRD-006 P0.1 migration](../supabase/migrations/20260503000001_structured_ingredients_and_household.sql). Number of children in the household. Combined with `adults` to compute total household size for grocery scaling (PRD-006 Bite γ). CHECK constraint `household_prefs_eater_counts_chk` enforces `>= 0`. |
| `pantry_staples` | `text[]` NOT NULL DEFAULT `'{}'` | **Added 2026-05-06** via [PRD-003 P0.2 migration](../supabase/migrations/20260506000001_household_preferences_pantry_staples.sql). Array of free-text ingredient strings the user always has on hand. The grocery-list endpoint excludes any line item matching a staple by case-insensitive substring (so "salt" filters out "kosher salt", "sea salt", etc.). Normalized in [`src/lib/preferences.js`](../src/lib/preferences.js) before write: trim + lowercase + dedupe (same pattern as `excluded_ingredients`). No app-side vocabulary check — the substring filter is intentionally permissive. |
| `usual_days` | `smallint[]` NOT NULL DEFAULT `'{0,1,2,3,4}'` | **Added 2026-11-02** via [PRD-008 phase 2b-1 migration](../supabase/migrations/20261102000002_week_days.sql). The household's "usual days" (D8): which days of the week an untouched week shows on the new Prep Table. Sunday = 0 … Saturday = 6. Starts Sun–Thu. [`saveWeekDays()`](../src/lib/plannedMeals.js) copies a changed week's days here (unless she emptied the week). CHECK `household_preferences_usual_days_valid` = `rr_valid_week_days(usual_days, 1)`: 1–7 days, each 0–6, no repeats. |
| `created_at` | `timestamptz` NOT NULL | Default `now()`. |
| `updated_at` | `timestamptz` NOT NULL | Default `now()`. Maintained by the `household_preferences_set_updated_at` `BEFORE UPDATE` trigger. |

**Constraints:**
- `household_preferences_usual_days_valid` — **Added 2026-11-02** — `CHECK (public.rr_valid_week_days(usual_days, 1))`.
- `max_prep_time_positive` — `CHECK (max_prep_time_minutes IS NULL OR max_prep_time_minutes > 0)`.
- `household_prefs_eater_counts_chk` — **Added 2026-05-03** — `CHECK (adults >= 1 AND children >= 0)`. Guards against a zero-adult household (would break serving-size division in Bite γ).

**Trigger:** `household_preferences_set_updated_at` — `BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION public.household_preferences_set_updated_at()`. Plain plpgsql function (the `moddatetime` extension is intentionally NOT enabled — a small in-repo trigger is cheaper than a new extension).

**RLS:** four owner-scoped per-operation policies set in the migration — `household_preferences_select_own`, `household_preferences_insert_own`, `household_preferences_update_own`, `household_preferences_delete_own` — all keyed on `auth.uid() = user_id`, role `authenticated`. Mirrors the `meal_plan_items` / `vault_options` pattern.

### `public.grocery_lists`
**Added 2026-05-02** via [PRD-003 P0.1 migration](../supabase/migrations/20260502000001_grocery_lists_schema.sql). One grocery list per meal-planning period (or ad-hoc, without a plan). Foundation only — no API endpoint or UI until Phase 1.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` NOT NULL | PK, `DEFAULT gen_random_uuid()`. |
| `user_id` | `uuid` NOT NULL | References `auth.users(id)` `ON DELETE CASCADE`. RLS key. |
| `meal_plan_id` | `uuid` nullable | References `meal_plans(id)` `ON DELETE SET NULL`. `NULL` = ad-hoc list (no plan). Unique partial index `grocery_lists_user_plan_idx` on `(user_id, meal_plan_id) WHERE meal_plan_id IS NOT NULL` prevents two lists for the same plan. |
| `share_token` | `text` nullable | Unique. `NULL` until the user generates a share link (Phase 3 P0.9). Set back to `NULL` on revoke (P0.10). The `anon` RLS policy (`grocery_lists_public_share`) allows SELECT when `share_token IS NOT NULL`; the application always queries `WHERE share_token = :token` for validation. |
| `created_at` | `timestamptz` NOT NULL | Default `now()`. |
| `updated_at` | `timestamptz` NOT NULL | Default `now()`. Maintained by `grocery_lists_set_updated_at` `BEFORE UPDATE` trigger (same pattern as `household_preferences`). |

**Indexes:**
- `grocery_lists_pkey` on `(id)` — primary key
- `grocery_lists_share_token_key` unique on `(share_token)` — from the `UNIQUE` column constraint
- `grocery_lists_user_idx` on `(user_id)` — fast "all lists for a user" lookup
- `grocery_lists_user_plan_idx` unique partial on `(user_id, meal_plan_id) WHERE meal_plan_id IS NOT NULL` — one plan → at most one list; ad-hoc lists (NULL plan) unconstrained

**Trigger:** `grocery_lists_set_updated_at` — `BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION public.grocery_lists_set_updated_at()`. Same in-repo plpgsql pattern as `household_preferences`; no `moddatetime` extension.

**RLS:** five policies:
- `grocery_lists_select_own` / `insert_own` / `update_own` / `delete_own` — four owner-scoped per-operation policies, role `authenticated`, keyed on `auth.uid() = user_id`
- `grocery_lists_public_share` — SELECT only, role `anon`, `USING (share_token IS NOT NULL)`. No-op until Phase 3 populates share tokens.

### `public.grocery_list_items`
**Added 2026-05-02** via [PRD-003 P0.1 migration](../supabase/migrations/20260502000001_grocery_lists_schema.sql). Individual line items within a grocery list. No `user_id` column — ownership derived by subquery join to `grocery_lists.user_id`.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` NOT NULL | PK, `DEFAULT gen_random_uuid()`. |
| `list_id` | `uuid` NOT NULL | References `grocery_lists(id)` `ON DELETE CASCADE`. Indexed via `grocery_list_items_list_idx`. |
| `name` | `text` NOT NULL | Item name as returned by the AI (or typed by the user for ad-hoc items). |
| `quantity` | `text` nullable | Free-text AI output. Since 2026-11-05 (`20261105000002`): **what to buy**, in store units ("2", "1¼ lb", "1 bag (5 oz)"); before that, the scaled recipe amount ("1.125 lbs"). `NULL` = not specified. Structured `{value, unit}` is a P2 future (PRD OQ.A). |
| `recipe_quantity` | `text` nullable | **Added 2026-11-05** via [`20261105000002_grocery_items_shop_amounts.sql`](../supabase/migrations/20261105000002_grocery_items_shop_amounts.sql). What the week's recipes use in total ("1⅛ lb"), shown as "Recipes use …" under the buy amount when it differs. `NULL` = unknown (lists made before this column). Decimals become kitchen fractions (`src/lib/groceryAmounts.js`). |
| `assumed` | `boolean` NOT NULL | **Added 2026-11-05** (same migration). Default `false`. `TRUE` = a long-lasting cupboard item (spices, oils, sauces) shown under "Assumed you have" on the Prep Table's grocery sheet instead of on the list; **Add** sets it `false`. "Always have" writes `household_preferences.pantry_staples` instead (no column here). Undo: [`rollback_20261105000002.sql`](../supabase/migrations/rollback_20261105000002.sql). |
| `section` | `text` NOT NULL | Default `'Other'`. One of `GROCERY_SECTIONS` from [`src/lib/constants.js`](../src/lib/constants.js). Enforced first by app-level validation; the `grocery_list_items_section_valid` CHECK constraint is a defense-in-depth backstop. Adding a new section requires both `constants.js` and a migration to relax this CHECK. |
| `is_bought` | `boolean` NOT NULL | Default `false`. Toggled when the user (or spouse via local state) checks off an item. |
| `is_adhoc` | `boolean` NOT NULL | Default `false`. `TRUE` for items added manually (not from AI generation). Default section = `'Other'` per PRD OQ.E; AI section-suggest on ad-hoc is a P1 enhancement. |
| `created_at` | `timestamptz` NOT NULL | Default `now()`. |

**Constraint:** `grocery_list_items_section_valid` — `CHECK (section IN ('Produce','Meat & Seafood','Dairy','Pantry','Frozen','Bakery','Beverages','Other'))`. Mirrors `GROCERY_SECTIONS` in `src/lib/constants.js`.

**Index:** `grocery_list_items_list_idx` on `(list_id)` — primary access pattern (load all items for a list).

**RLS:** five policies, all using a subquery join through `grocery_lists`:
- `grocery_list_items_select_own` / `insert_own` / `update_own` / `delete_own` — owner-scoped, role `authenticated`, `USING/WITH CHECK (list_id IN (SELECT id FROM grocery_lists WHERE user_id = auth.uid()))`. Uses the IN-subquery form rather than EXISTS — keeps the policy column reference (`list_id`) outside the subquery so PostgreSQL unambiguously resolves it to the policy table's column.
- `grocery_list_items_public_share` — SELECT only, role `anon`, `USING (list_id IN (SELECT id FROM grocery_lists WHERE share_token IS NOT NULL))`

### `public.ingredient_classifications_cache`
**Added 2026-05-06** via [ADR-004 migration](../supabase/migrations/20260506000003_ai_response_caches.sql). Cross-user shared cache of AI ingredient classifications. Backs `/api/classify-ingredients` (called internally by `/api/analyze-recipe` on save, plus admin scripts). Keyed on `(recipe_name_norm, ingredient_name_norm)` — both lowercased + whitespace-trimmed. First-answer-wins via `INSERT … ON CONFLICT DO NOTHING`.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` NOT NULL | PK, `DEFAULT gen_random_uuid()`. |
| `recipe_name_norm` | `text` NOT NULL | Lowercased + trimmed recipe name. Half of the cache key. |
| `ingredient_name_norm` | `text` NOT NULL | Lowercased + trimmed ingredient name. Compound forms like `"onion/garlic"` are preserved verbatim per the classifier prompt — they are NOT split on the slash. |
| `essentiality` | `text` NOT NULL | One of `'essential'` or `'omittable'`. CHECK-enforced. |
| `created_at` | `timestamptz` NOT NULL | Default `now()`. |

**Constraints:**
- `ingredient_classifications_cache_essentiality_valid` — `CHECK (essentiality IN ('essential', 'omittable'))`
- `ingredient_classifications_cache_key_unique` — `UNIQUE (recipe_name_norm, ingredient_name_norm)`. Backs the lookup index AND the `ON CONFLICT` target for first-answer-wins.

**Index:** the UNIQUE constraint above creates a btree on `(recipe_name_norm, ingredient_name_norm)`. Postgres uses it for both the equality on `recipe_name_norm` and the `IN`/`= ANY` on `ingredient_name_norm`. No additional index needed.

**RLS:** one policy:
- `ingredient_classifications_cache_select_all` — SELECT, roles `authenticated, anon`, `USING (true)`. Open read is intentional (non-sensitive shared cache).
- **No INSERT/UPDATE/DELETE policies.** Writes only via `SUPABASE_SERVICE_ROLE_KEY`, which bypasses RLS. This is the security boundary preventing cache poisoning by anon-key holders.

### `public.meal_name_normalizations_cache`
**Added 2026-05-06** via [ADR-004 migration](../supabase/migrations/20260506000003_ai_response_caches.sql). Cross-user shared cache of `/api/normalize-meal-name` answers. One row per unique normalized input.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` NOT NULL | PK, `DEFAULT gen_random_uuid()`. |
| `input_norm` | `text` NOT NULL | Lowercased + trimmed user input. UNIQUE (the cache key). |
| `corrected` | `text` NOT NULL | Title-cased + spell-corrected output as returned by Haiku. Stored verbatim with capitalization preserved. |
| `created_at` | `timestamptz` NOT NULL | Default `now()`. |

**Constraint:** UNIQUE on `input_norm` (auto-named by Postgres as `meal_name_normalizations_cache_input_norm_key`). Backs both the lookup index and first-answer-wins.

**RLS:** one policy:
- `meal_name_normalizations_cache_select_all` — SELECT, roles `authenticated, anon`, `USING (true)`.
- **No INSERT/UPDATE/DELETE policies** (same service-role-only-writes pattern as `ingredient_classifications_cache`).

### `public.plan_drafts`
**Added 2026-10-31** via [migration](../supabase/migrations/20261031000001_plan_drafts.sql) (TASKS.md: plan saved only on one device, P2-6). The pre-serve meal-plan draft, mirrored from localStorage so it follows the user across devices. Deliberately separate from `meal_plans`: every reader of `meal_plans` assumes a row there is a served plan. The row is deleted when the plan is served or reset.

| Column | Type | Notes |
|---|---|---|
| `user_id` | `uuid` NOT NULL | PK (one draft per user). References `auth.users(id)` `ON DELETE CASCADE`. RLS key. |
| `plan` | `jsonb` NOT NULL | Default `'[]'`. Array of slots in the client's `brainstorm_plan` shape (`scheduled_date`, `name`, `id`, `is_wildcard`, `source_url`, `source`). CHECK: must be a JSON array. |
| `selected_dates` | `jsonb` NOT NULL | Default `'[]'`. Array of `YYYY-MM-DD` strings (the client's `brainstorm_plan_dates`). CHECK: must be a JSON array. |
| `updated_at` | `timestamptz` NOT NULL | Default `now()`. Set by the client to the same timestamp it writes to localStorage `brainstorm_plan_saved_at`, so the load path can tell which copy is newer (`pickNewerDraft` in `src/lib/planDraft.js`). |

**RLS:** four owner-scoped per-operation policies (`plan_drafts_{select,insert,update,delete}_own`), role `authenticated`, keyed on `auth.uid() = user_id`. The household spec (North Star: "the plan doesn't stall on Matt") will move ownership from a user to a household.

### `public.planned_meals` (PRD-008 phase 2a)
**Added 2026-11-02** via [migration](../supabase/migrations/20261102000001_calendar_data.sql). One row per meal on a date (D1, D2) — replaces `meal_plans` + `meal_plan_items` at the phase 2c switch-over. Nothing in the app reads it until then. Kitchen table: household-owned, the four membership rules.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK. |
| `household_id` | `uuid` NOT NULL | Default `current_household_id()`. FK `households` `ON DELETE CASCADE`. |
| `planned_on` | `date` nullable | The day. **`NULL` = the Maybe list** (replaces `is_shortlisted`). Indexed `(household_id, planned_on)` + partial index for Maybe rows. |
| `position` | `int` NOT NULL | Default 0. Order within the day. |
| `name` | `text` NOT NULL | Snapshot of the meal name. CHECK not blank. |
| `vault_id` | `uuid` nullable | FK `vault` `ON DELETE SET NULL`. |
| `add_on` | `text` nullable | **Added 2026-11-14** ([migration](../supabase/migrations/20261114000001_planned_meals_add_on.sql), "Meal shapes"). A small extra on this one meal — "shrimp" on Penne alla Vodka. Plain text, never a cookbook recipe; the recipe link (`vault_id`) never changes because of it. CHECK `planned_meals_add_on_valid`: NULL, or trimmed and 1–80 characters. Shown as "Penne alla Vodka + shrimp"; the grocery list sends it to the AI to estimate, tied to the recipe's yield. Adding, changing or clearing it stamps the week "changed since confirmed". |
| `is_wildcard`, `source_url` | `bool` NOT NULL default false, `text` | As on `meal_plan_items`. |
| `cooked`, `cooked_at` | `bool` NOT NULL default false, `timestamptz` | CHECKs: `cooked_at` only when cooked; a Maybe row can't be cooked. Past + not cooked = "planned, not cooked" (goal 7). |
| `assigned_to`, `assigned_at` | `uuid` → `auth.users` `ON DELETE SET NULL`, `timestamptz` | "Matt's night" (phase 3). CHECK: no `assigned_at` without `assigned_to`. |
| `user_id` | `uuid` nullable | Who added it (PRD `added_by`). Default `auth.uid()`; FK `ON DELETE SET NULL` so a deleted account doesn't take household meals with it. The insert rule requires it to be the caller. |
| `created_at`, `updated_at` | `timestamptz` NOT NULL | `updated_at` kept by the `planned_meals_set_updated_at` trigger. |
| `legacy_item_id`, `legacy_synced_at` | `uuid` UNIQUE, `timestamptz` | The `meal_plan_items` row it was copied from, and when the copy last wrote it. `updated_at > legacy_synced_at` = edited on the new screens since (the copy then leaves it alone). Dropped in phase 4. |

### `public.week_confirmations` (PRD-008 phase 2a)
**Added 2026-11-02**, same migration. "Confirm the week" as a stamp on a date range (D4), not a lock.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK. |
| `household_id` | `uuid` NOT NULL | As above. |
| `starts_on`, `ends_on` | `date` NOT NULL | Inclusive. CHECK `ends_on >= starts_on`; UNIQUE `(household_id, starts_on, ends_on)`. New weeks will be Sun–Sat (D8); copied ones keep their old period range. |
| `user_id` | `uuid` nullable | Who confirmed (PRD `confirmed_by`). Same rules as `planned_meals.user_id`. |
| `confirmed_at` | `timestamptz` NOT NULL | Default `now()`. Copied rows: the old `served_at`. |
| `changed_at` | `timestamptz` nullable | Stamped by the `planned_meals_mark_week_changed` trigger when a meal in the range is added, removed, renamed, re-linked to another recipe, given a different add-on (since 2026-11-14), or moved in/out. Not by ticking cooked, reordering or assigning. **"Changed since confirmed" = `changed_at > confirmed_at`.** |
| `grocery_list_id` | `uuid` UNIQUE nullable | FK `grocery_lists` `ON DELETE SET NULL`. The week's list (P0.6). Copied rows: the list that was tied to the old plan. |
| `created_at`, `updated_at` | `timestamptz` NOT NULL | Trigger-maintained `updated_at`. |
| `legacy_plan_id`, `legacy_synced_at` | `uuid` UNIQUE, `timestamptz` | The served `meal_plans` row it was copied from. Dropped in phase 4. |

**`public.rr_legacy_copied` (2a, admin-only):** `(kind 'item'|'plan', legacy_id)` PK, `copied_at`. Every old row the copy has ever copied, so a copy deleted on the new screens is never re-added. Security on, no rules, no app grants. Dropped in phase 4.

**Functions (2a):** `rr_set_updated_at()` (trigger; wall-clock time so an edit made while a copy runs still counts as newer; the copy's own writes keep its timestamp), `rr_mark_week_changed()` (trigger; skipped while the copy runs, via the `rr.legacy_copy` setting), `rr_copy_legacy_plans()` — admin-only (not executable by `authenticated`/`anon`), run in the SQL Editor; re-runnable; mirrors the old tables (adds new, updates changed, removes deleted) but never touches a copied row edited on the new screens and never re-adds one deleted there; an old plan moved onto a range already confirmed on the new screens leaves the new one alone; returns counts as JSON.

### `public.week_days` (PRD-008 phase 2b-1)
**Added 2026-11-02** via [migration](../supabase/migrations/20261102000002_week_days.sql). The days a specific week shows, for weeks she changed with the day buttons (D8, option B). A week with no row shows `household_preferences.usual_days`. A day with a meal always shows; the app adds it ([`src/lib/weekRange.js`](../src/lib/weekRange.js) `shownDays`), it is never stored. Kitchen table: household-owned, the four membership rules (insert also checks `user_id = auth.uid()`), no anon access.

| Column | Type | Notes |
|---|---|---|
| `household_id` | `uuid` NOT NULL | Default `current_household_id()`. FK `households` `ON DELETE CASCADE`. PK part 1. |
| `week_start` | `date` NOT NULL | The Sunday the week starts on. CHECK `week_days_starts_sunday` (`extract(dow) = 0`). PK part 2. |
| `days` | `smallint[]` NOT NULL | Shown days, Sunday = 0 … Saturday = 6. CHECK `week_days_days_valid` = `rr_valid_week_days(days, 0)`: 0–7 days (empty = a vacation week), each 0–6, no repeats. |
| `user_id` | `uuid` nullable | Who changed it last. Default `auth.uid()`, FK `auth.users` `ON DELETE SET NULL`. |
| `created_at`, `updated_at` | `timestamptz` NOT NULL | `updated_at` maintained by `week_days_set_updated_at` (reuses 2a's `rr_set_updated_at()`). |

**Function (2b-1):** `rr_valid_week_days(smallint[], integer)` — IMMUTABLE, `search_path = ''`. True when the list is one-dimensional, has between `p_min` and 7 entries, each 0–6, no nulls, no repeats. Used by both CHECKs.

### `public.cook_nights` (PRD-008 phase 3a)
**Added 2026-11-08** via [migration](../supabase/migrations/20261108000001_cook_nights.sql). Whose night a date is ("Matt's night", P0.5). Separate from the meals on that date: a night is usually handed over before there is a meal. No row = an ordinary night; taking a night back deletes the row. Kitchen table: household-owned, the four membership rules (insert also checks `user_id = auth.uid()`), no anon access.

| Column | Type | Notes |
|---|---|---|
| `household_id` | `uuid` NOT NULL | Default `current_household_id()`. FK `households` `ON DELETE CASCADE`. PK part 1. |
| `cooks_on` | `date` NOT NULL | The night. PK part 2: one cook per date. |
| `cook_id` | `uuid` NOT NULL | Whose night. FK `auth.users` `ON DELETE CASCADE`. Must be a member of the household: trigger `cook_nights_cook_is_member` → `rr_cook_is_member()` (SECURITY INVOKER, so an outsider can't probe membership; also stops admin inserts). |
| `user_id` | `uuid` nullable | Who handed it over. Default `auth.uid()`, FK `auth.users` `ON DELETE SET NULL`. Either member may change it (both edit everything). |
| `assigned_at` | `timestamptz` NOT NULL | When it was handed over (default `now()`). Restarted by `cook_nights_reassigned` → `rr_cook_nights_reassigned()` when `cook_id` changes. With the first meal's `created_at` on that date it measures "nights filled within 2 days" (P1.1). |
| `created_at`, `updated_at` | `timestamptz` NOT NULL | `updated_at` maintained by `cook_nights_set_updated_at` (`rr_set_updated_at()`). |

### `public.week_ready` (Who's ready)
**Added 2026-12-05** via [migration](../supabase/migrations/20261205000001_week_ready.sql). The weekly sign-in sheet behind "I'm done picking" (design A, Matt 2026-11-29). One row per household + week + person; no row = still picking; "Not done yet" deletes your row. Never blocks Confirm. Membership rules: everyone in the household reads it; insert / update / delete only your own row (`user_id = auth.uid()`). No anon access. In the Realtime publication.

| Column | Type | Notes |
|---|---|---|
| `household_id` | `uuid` NOT NULL | Default `current_household_id()`. FK `households` `ON DELETE CASCADE`. |
| `starts_on` | `date` NOT NULL | The week's Sunday (CHECK `week_ready_starts_on_sunday`). |
| `user_id` | `uuid` NOT NULL | Who said done. Default `auth.uid()`. FK `auth.users` `ON DELETE CASCADE`. |
| `done_at` | `timestamptz` NOT NULL | When ("Done 2 min ago"). Saying done again restarts it. |
| `created_at`, `updated_at` | `timestamptz` NOT NULL | `updated_at` via `week_ready_set_updated_at`. |

PK `(household_id, starts_on, user_id)`. Trigger `week_ready_reset_notes` → `rr_week_ready_reset_notes()`: an update or delete clears that person's `week_changes` for the week.

### `public.week_changes` (the change note)
**Added 2026-12-05**, same migration. After you said you're done for a week, a change you make to a day's meals in that week (add, remove, rename, move, add-on; not ticks or reordering) is recorded as what the day had → what it has now. Written **only** by triggers on `planned_meals` (`planned_meals_week_change_before` / `_after` → `rr_week_change_before()` / `rr_week_change_after()`, SECURITY DEFINER); members can read and delete (the app clears a week's notes after Confirm, Update list or Keep as is). Changing a day back removes its note. In the Realtime publication.

| Column | Type | Notes |
|---|---|---|
| `household_id` | `uuid` NOT NULL | FK `households` `ON DELETE CASCADE`. |
| `starts_on` | `date` NOT NULL | The week's Sunday. |
| `planned_on` | `date` NOT NULL | The day that changed. |
| `user_id` | `uuid` NOT NULL | Who changed it (they had said done). |
| `before_meals` | `text` nullable | The day's meals when first changed (`rr_day_meals()`: names + add-ons in order); NULL = the day was empty. |
| `after_meals` | `text` nullable | The day's meals now; NULL = now empty. |
| `changed_at` | `timestamptz` NOT NULL | Last change. |

PK `(household_id, starts_on, planned_on, user_id)`. Helpers: `rr_day_meals(uuid, date)`, `rr_week_start(date)`, `rr_note_days(text, planned_meals, planned_meals)`.

**Realtime (2026-12-05):** `planned_meals`, `cook_nights`, `week_confirmations`, `week_ready` and `week_changes` are in the `supabase_realtime` publication, so the Prep Table on the other phone reloads on its own. The publication was empty before.

### `ai_usage` and `ai_cap_exempt` (2026-12-22, ADR-006)

The monthly AI cap: $2 per household, $20 for everyone together. Only the API server reads or writes these.

| Column (`ai_usage`) | Type | Notes |
|---|---|---|
| `household_id` | `uuid` NOT NULL | FK → `households` ON DELETE CASCADE. PK with `month` + `endpoint` |
| `month` | `date` NOT NULL | The 1st, UTC (CHECK) |
| `endpoint` | `text` NOT NULL | e.g. `analyze-recipe` |
| `calls` | `integer` NOT NULL default 0 | |
| `cost_micros` | `bigint` NOT NULL default 0 | Millionths of a dollar; never negative (CHECK) |
| `updated_at` | `timestamptz` NOT NULL default `now()` | |

`ai_cap_exempt`: `household_id uuid PK` (FK → `households` ON DELETE CASCADE), `added_at timestamptz`.

Functions (service role only, `search_path = ''`): `ai_budget_reserve(p_user_id, p_endpoint, p_cost_micros, p_household_cap_micros, p_total_cap_micros) → jsonb`
puts a call's highest cost on the tab or refuses; `ai_budget_settle(p_household_id, p_month, p_endpoint, p_delta_micros)` corrects it.

## Views

### `public.current_leftovers`
**Added 2026-04-19** via [ADR-001 Phase 1 migration](../supabase/migrations/20260418000001_planning_periods_schema.sql). **Patched 2026-05-30** via [shortlist-exclude migration](../supabase/migrations/20260530000002_current_leftovers_exclude_shortlist.sql) to filter out `is_shortlisted = true` rows that were leaking through with NULL `scheduled_date` and crashing the LeftoverPicker. The SQL view that powers the gap-day "leftovers to roll forward" UI.

**Definition:** uncooked, **non-shortlisted** `meal_plan_items` from finalized planning periods whose `period_end` is in the past but within the last 14 days. The 14-day cap is a label-staleness rule per the ADR Retention Policy — the underlying rows are never deleted; they just stop appearing as "actionable leftovers" after two weeks. Shortlisted ("Maybe") rows are excluded because they were never scheduled (their `scheduled_date` is NULL by design).

```sql
SELECT mpi.*, mp.period_start AS source_period_start,
                mp.period_end   AS source_period_end,
                mp.finalized_at AS source_finalized_at
FROM meal_plan_items mpi
JOIN meal_plans mp ON mpi.meal_plan_id = mp.id
WHERE mpi.cooked = false
  AND mpi.is_shortlisted = false
  AND mp.finalized_at IS NOT NULL
  AND mp.period_end < CURRENT_DATE
  AND mp.period_end >= (CURRENT_DATE - INTERVAL '14 days');
```

**RLS:** views inherit RLS from their underlying tables. Since both `meal_plans` and `meal_plan_items` have owner-scoped RLS on `user_id`, this view automatically returns only the calling user's leftovers. No separate policy needed.

## Storage

### `recipe_images`
- Referenced at `src/pages/Vault/useVault.js` (the upload + `getPublicUrl` calls; current line numbers ~163, ~167 — line numbers drift, prefer grep `recipe_images`).
- Upload path today: `recipe-<epoch-ms>.jpg` at bucket root.
- RLS policies: see the table at the top of this document.
- See [`supabase/audits/c3_rls_remediation_templates.sql`](../supabase/audits/c3_rls_remediation_templates.sql)
  for the recommended per-user-folder policy pattern and the caveat about
  migrating existing objects before switching scoping models.

## Migrations

The repo's source-of-truth for schema changes is [`supabase/migrations/`](../supabase/migrations/). Migrations are timestamp-prefixed and idempotent. Apply via the Supabase SQL Editor (paste into a query window and run) or the Supabase CLI if installed.

| File | Date | Purpose |
|---|---|---|
| [`00000000000000_baseline_schema.sql`](../supabase/migrations/00000000000000_baseline_schema.sql) | 2026-04-25 | Baseline schema (foundational tables created by hand pre-Phase-1; needed so Supabase Preview Branches can replay the migration tree from a blank DB). |
| [`20260418000001_planning_periods_schema.sql`](../supabase/migrations/20260418000001_planning_periods_schema.sql) | 2026-04-19 (applied) | ADR-001 Phase 1: extends `meal_plans` with period dates + `finalized_at`; creates `meal_plan_items`, `current_leftovers` view, EXCLUDE constraint, RLS policies; backfills existing rows. See [ADR-001](../adr/ADR-001-planning-period-save-state.md). |
| [`verify_20260418.sql`](../supabase/migrations/verify_20260418.sql) | 2026-04-19 | Read-only verification queries to confirm Phase 1 migration applied correctly. Run after the migration above. |
| [`20260425000001_meals_vault_link.sql`](../supabase/migrations/20260425000001_meals_vault_link.sql) | 2026-04-25 | PRD-001 Phase 1 (P0.1): enables `pg_trgm`, adds `meals.vault_id` (FK → `vault(id)` ON DELETE SET NULL) + `(user_id, vault_id)` index, defines the `vault_fuzzy_match` RPC. Restores the meals → vault link the recommendation engine relies on. |
| [`verify_20260425.sql`](../supabase/migrations/verify_20260425.sql) | 2026-04-25 | Read-only verification queries for the meals→vault link migration. Confirms `pg_trgm`, the new column + FK + index + comment, the RPC, and includes a sanity-check probe for the schema-doc gap on `meals.notes`. |
| [`20260426000003_vault_family_rating.sql`](../supabase/migrations/20260426000003_vault_family_rating.sql) | 2026-04-26 | PRD-001 P1.1: adds `vault.family_rating` (smallint, nullable, CHECK 1..5). Single shared household rating; drives the "family hits" signal that PRD-002 (Meal Planning) will consume. Filename uses `…000003` so the two reserved slots (`…000001`, `…000002`) for PRD-001 Phase 2 (vault soft-delete + vault_options) can land cleanly later. |
| [`verify_20260426_family_rating.sql`](../supabase/migrations/verify_20260426_family_rating.sql) | 2026-04-26 | Read-only verification queries for the family-rating migration: column shape, CHECK constraint, comment, and a smoke-count of unrated/rated rows. |
| [`20260426000001_vault_soft_delete.sql`](../supabase/migrations/20260426000001_vault_soft_delete.sql) | 2026-04-26 | PRD-001 Phase 2 Step 1 (P0.5): adds `vault.deleted_at` (timestamptz, nullable) + partial index `vault_user_active_idx ON vault (user_id) WHERE deleted_at IS NULL`. Updates the `vault_fuzzy_match` RPC body to filter `AND v.deleted_at IS NULL` (same signature as Phase 1 — `match_id`, `match_name`, `image_url`, `similarity`). Note: this is filename slot `…000001` even though it ships AFTER `…000003` (P1.1) — the slot was reserved for Phase 2 in advance. Both apply cleanly because the user runs migrations manually via the Supabase SQL Editor; ordering is per-application not by filename. |
| [`verify_20260426_soft_delete.sql`](../supabase/migrations/verify_20260426_soft_delete.sql) | 2026-04-26 | Read-only verification queries for the soft-delete migration: column shape, partial-index existence, comment, RPC body has the new filter, RPC output columns are still `match_id`/`match_name`/`image_url`/`similarity`, and a smoke-count of active vs. soft-deleted rows. |
| [`20260426000002_vault_options_table.sql`](../supabase/migrations/20260426000002_vault_options_table.sql) | 2026-04-26 | PRD-001 Phase 2 Step 3 (P0.7): creates `public.vault_options` table with composite PK `(user_id, category, value)`, CHECK constraint on the nine canonical category names, owner-scoped RLS. Backs `src/lib/vaultOptions.js`; replaces the previous `vault_extra_*` localStorage scheme in `Vault.jsx`. |
| [`verify_20260426_vault_options.sql`](../supabase/migrations/verify_20260426_vault_options.sql) | 2026-04-26 | Read-only verification queries for the vault_options migration: column shape, primary key, CHECK contents, RLS policies, RLS-enabled bit. |
| [`20260427000001_vault_prep_time.sql`](../supabase/migrations/20260427000001_vault_prep_time.sql) | 2026-04-27 | PRD-002 Phase 2 (P0.4): adds `vault.prep_time_minutes` (int, nullable, CHECK > 0). Populated by the `analyzeRecipe` AI prompt (extended in the same PR) or by the user via the recipe-add form. Drives the prep-time badge in BrainstormMode and (paired with the forthcoming `household_preferences` in Phase 3) the prep-time scoring penalty in `src/lib/recommendations.js`. |
| [`verify_20260427_prep_time.sql`](../supabase/migrations/verify_20260427_prep_time.sql) | 2026-04-27 | Read-only verification queries for the prep-time migration: column shape, CHECK constraint, comment, and a smoke-count of unrated/rated rows. |
| [`20260427000002_meal_plan_items_shortlist.sql`](../supabase/migrations/20260427000002_meal_plan_items_shortlist.sql) | 2026-04-27 | PRD-002 Phase 4 (P0.6): relaxes `meal_plan_items.scheduled_date` to nullable, adds `is_shortlisted` boolean (default `false`), and a biconditional CHECK `(scheduled_date IS NULL) = is_shortlisted` so every row is exactly one of "scheduled" or "shortlisted". Adds a partial index `meal_plan_items_user_shortlist_idx` for the Maybe-tab query. RLS policies on `meal_plan_items` already cover the new column (no policy changes). |
| [`verify_20260427_shortlist.sql`](../supabase/migrations/verify_20260427_shortlist.sql) | 2026-04-27 | Read-only verification queries for the shortlist migration: column shape, CHECK constraint, comment, partial index, and a smoke-count confirming every existing row is still scheduled (none shortlisted yet). |
| [`20260427000003_household_preferences.sql`](../supabase/migrations/20260427000003_household_preferences.sql) | 2026-04-27 | PRD-002 Phase 3 (P0.1): creates `public.household_preferences` (one row per user; `user_id` PK; `dietary_restrictions`/`excluded_ingredients`/`excluded_cuisines` as `text[] NOT NULL DEFAULT '{}'`; nullable `max_prep_time_minutes` with CHECK > 0 meaning "use app default"; `created_at`/`updated_at` timestamptz). Owner-scoped per-operation RLS, role `authenticated`. Adds an in-repo `BEFORE UPDATE` trigger function `household_preferences_set_updated_at` (no `moddatetime` extension). Backs `src/lib/preferences.js`; consumed by P0.2 settings UI and P0.3 recommender hard-filter (separate PRs). |
| [`verify_20260427_household_preferences.sql`](../supabase/migrations/verify_20260427_household_preferences.sql) | 2026-04-27 | Read-only verification queries for the household_preferences migration: column shape, primary key, CHECK constraint, RLS-enabled bit, four per-operation policies, `BEFORE UPDATE` trigger and its function, and a row-count smoke check (expected 0 immediately after migration). |
| [`20260428000001_vault_ingredients_classified.sql`](../supabase/migrations/20260428000001_vault_ingredients_classified.sql) | 2026-04-28 | PRD-004 Phase A (P0.1): adds `vault.ingredients_classified` (`jsonb` nullable). Shape `[{name, essentiality, source}, ...]` per ADR-002. NULL until populated by the bulk-backfill script. Existing owner-scoped vault RLS policies cover the new column — no policy work required. |
| [`verify_20260428_ingredients_classified.sql`](../supabase/migrations/verify_20260428_ingredients_classified.sql) | 2026-04-28 | Read-only verification queries for the ingredients_classified migration: column shape, comment, smoke counts of classified vs unclassified rows, and an RLS sanity check confirming the existing vault policies are intact. |
| [`20260502000001_grocery_lists_schema.sql`](../supabase/migrations/20260502000001_grocery_lists_schema.sql) | 2026-05-02 | PRD-003 Phase 1 (P0.1): creates `public.grocery_lists` and `public.grocery_list_items`. `grocery_lists` has `user_id`, `meal_plan_id` (FK `ON DELETE SET NULL`), `share_token` (unique nullable), `created_at`, `updated_at` + an `BEFORE UPDATE` trigger. `grocery_list_items` has `list_id`, `name`, `quantity` (free-text, OQ.A), `section` (CHECK against `GROCERY_SECTIONS`), `is_bought`, `is_adhoc`. Owner-scoped per-operation RLS on both tables; `anon`-role public SELECT policies for the share-link flow (no-op until Phase 3 populates tokens). Unique partial index `grocery_lists_user_plan_idx` prevents duplicate lists per plan while allowing multiple ad-hoc lists. No UI, no API endpoint — schema foundation only. |
| [`verify_20260502.sql`](../supabase/migrations/verify_20260502.sql) | 2026-05-02 | Read-only verification queries for the grocery schema migration: column shapes (both tables), RLS-enabled bits, all five owner-scoped + one anon SELECT policy on each table, all indexes, the section CHECK constraint definition, and an empty-row smoke check. Behavioral testing (CHECK rejection, unique-index blocking, RLS isolation) is covered at the application layer (Vitest + e2e). |
| [`20260503000001_structured_ingredients_and_household.sql`](../supabase/migrations/20260503000001_structured_ingredients_and_household.sql) | 2026-05-03 | PRD-006 P0.1: additive migration. Adds `vault.ingredients_structured` (`jsonb` nullable — AI-parsed ingredient list; `NULL` = not yet parsed) and `vault.servings` (`int` nullable — AI-extracted yield; `NULL` = couldn't infer). Adds `household_preferences.adults` (`int NOT NULL DEFAULT 2`) and `household_preferences.children` (`int NOT NULL DEFAULT 0`). Adds CHECK constraint `household_prefs_eater_counts_chk` (`adults >= 1 AND children >= 0`). No new tables, no new RLS policies — existing vault and household_preferences owner-scoped policies cover the new columns. Existing rows get `NULL` for vault columns (Bite β backfill) and default values `(2, 0)` for the preference columns. |
| [`verify_20260503.sql`](../supabase/migrations/verify_20260503.sql) | 2026-05-03 | Read-only verification queries for the structured-ingredients migration: column shapes for all four new columns, CHECK constraint existence, behavioral CHECK rejection test (adults = 0 → rolls back), smoke check that existing vault rows have `NULL` for the new columns, smoke check that existing preference rows have the expected defaults. |
| [`20260506000001_household_preferences_pantry_staples.sql`](../supabase/migrations/20260506000001_household_preferences_pantry_staples.sql) | 2026-05-06 | PRD-003 P0.2: adds `household_preferences.pantry_staples` (`text[]` NOT NULL DEFAULT `'{}'`). Existing owner-scoped RLS policies cover the new column. |
| [`verify_20260506_pantry_staples.sql`](../supabase/migrations/verify_20260506_pantry_staples.sql) | 2026-05-06 | Read-only verification queries: column shape, default applied to existing rows. |
| [`20260506000002_meal_plans_served_feedback.sql`](../supabase/migrations/20260506000002_meal_plans_served_feedback.sql) | 2026-05-06 | PRD-002 P1.2: adds `meal_plans.served_feedback` (`text` nullable, CHECK `IN ('positive','negative')`). Captures user sentiment from the serve confirmation sheet. |
| [`verify_20260506000002.sql`](../supabase/migrations/verify_20260506000002.sql) | 2026-05-06 | Verify: column shape, CHECK constraint existence, behavioral test (allowed values succeed, invalid value raises check_violation). |
| [`20260506000003_ai_response_caches.sql`](../supabase/migrations/20260506000003_ai_response_caches.sql) | 2026-05-06 (**never applied to prod** — found 2026-11-07; rehearsed on preview 2026-11-07 with a new rollback `rollback_20260506000003.sql`; on prod, verify 8/8 re-run read-only 2026-12-05) | [ADR-004](../adr/ADR-004-server-side-ai-response-cache.md): creates `public.ingredient_classifications_cache` and `public.meal_name_normalizations_cache`. Cross-user shared caches for `/api/classify-ingredients` and `/api/normalize-meal-name`. UNIQUE constraints back first-answer-wins via `ON CONFLICT DO NOTHING`. RLS: open SELECT to `authenticated, anon`; NO INSERT/UPDATE/DELETE policies — writes are service-role-only by design. |
| [`verify_20260506000003_ai_response_caches.sql`](../supabase/migrations/verify_20260506000003_ai_response_caches.sql) | 2026-05-06 | Read-only verification queries for the AI cache migration: columns, CHECK + UNIQUE constraints, RLS-enabled bits, exactly-one-SELECT-policy assertion (catches accidental write-policy regressions), empty-row smoke counts. |
| [`20260530000001_api_rate_limits.sql`](../supabase/migrations/20260530000001_api_rate_limits.sql) | 2026-05-30 | PRD-001 P1.6 Phase 2: creates `public.api_rate_limits` with PK `(user_id, endpoint, window_start)`, RLS enabled (no anon/auth policies — service-role only), index `api_rate_limits_window_idx` on `window_start`, and the `increment_api_rate_limit(p_user_id, p_endpoint, p_window_start)` RPC for atomic UPSERT+increment. Used by the API server to enforce per-user per-minute limits (20 req/min for Sonnet, 60 for Haiku). |
| [`verify_20260530000001.sql`](../supabase/migrations/verify_20260530000001.sql) | 2026-05-30 | Read-only verification queries for the rate-limits migration: column shapes, RLS-enabled bit, no-anon/auth-policy assertion, window index existence, RPC function existence. |
| [`20260530000002_current_leftovers_exclude_shortlist.sql`](../supabase/migrations/20260530000002_current_leftovers_exclude_shortlist.sql) | 2026-05-30 | Hotfix: replaces the `current_leftovers` view definition to add `AND mpi.is_shortlisted = false`. The original view (from `20260418000001`) predates PRD-002 P0.6 and leaked shortlisted rows (which have `scheduled_date = NULL`) into the leftovers query. Those NULL dates crashed `LeftoverPicker.parseIso` and triggered the global ErrorBoundary right after the user confirmed dates for a new planning period. `CREATE OR REPLACE VIEW`, idempotent. |
| [`verify_20260530000002.sql`](../supabase/migrations/verify_20260530000002.sql) | 2026-05-30 | Read-only verification queries for the shortlist-exclude hotfix: view definition contains the new filter, no NULL `scheduled_date` rows survive, no shortlisted rows survive, view row count matches an inline simulation of the same WHERE clause. |
| [`20261031000001_plan_drafts.sql`](../supabase/migrations/20261031000001_plan_drafts.sql) | 2026-10-31 | TASKS.md P2-6: creates `public.plan_drafts` (PK `user_id`, `plan jsonb`, `selected_dates jsonb`, `updated_at`), JSON-array CHECKs, RLS with four owner-scoped policies for `authenticated`. Idempotent. Applied to prod 2026-11-01. |
| [`verify_20261031000001.sql`](../supabase/migrations/verify_20261031000001.sql) | 2026-10-31 | Read-only checks: 4 columns, RLS enabled, exactly 4 owner-scoped policies for `authenticated`, `user_id` is the PK. Note: the SQL Editor shows only the last result set — run checks one at a time, or as one combined SELECT. |
| [`20261101000001_households.sql`](../supabase/migrations/20261101000001_households.sql) | 2026-11-01 (applied to prod 2026-11-01) | PRD-008 P0.1: `households`, `household_members` (one per account), helpers, solo household per account + legacy household, `household_id` on the 8 kitchen tables (backfilled, NOT NULL, defaults to the caller's household), per-household uniqueness, sign-up trigger, and the shared-household step (email placeholders; skipped with a NOTICE until replaced in the pasted copy). Undo: [`rollback_20261101000001.sql`](../supabase/migrations/rollback_20261101000001.sql). |
| [`verify_20261101000001.sql`](../supabase/migrations/verify_20261101000001.sql) | 2026-11-01 | One SELECT, 40 checks: every account in exactly one household, every kitchen row has a household (and the owner's original one right after migration), ownerless rows in the legacy household, constraint/PK swaps, helper security, trigger, shared household has 2 members. |
| [`20261101000002_household_security_rules.sql`](../supabase/migrations/20261101000002_household_security_rules.sql) | 2026-11-01 (applied to prod 2026-11-01) | PRD-008 P0.2: membership rules on all kitchen tables + `grocery_list_items` via its list; `current_leftovers` → `security_invoker`, anon grant revoked; `vault_fuzzy_match` household-scoped. Undo: [`rollback_20261101000002.sql`](../supabase/migrations/rollback_20261101000002.sql) (run before rollback 1). |
| [`verify_20261101000002.sql`](../supabase/migrations/verify_20261101000002.sql) | 2026-11-01 | One SELECT (after a throwaway `pg_temp` helper that switches to the app's role): rules in place, an outsider and a logged-out visitor see 0 rows, a member sees all of their household and none of anyone else's. |
| [`supabase/rehearsal/`](../supabase/rehearsal/README.md) | 2026-11-01 | Preview-only rehearsal kit: prod-shaped schema rebuilt from prod's catalog, fake accounts, and a write-permission check (`03_write_checks.sql`). Every script refuses to run on a project with real accounts. |
| [`20261102000001_calendar_data.sql`](../supabase/migrations/20261102000001_calendar_data.sql) | 2026-11-02 (not yet on prod) | PRD-008 P0.3 (phase 2a): `planned_meals`, `week_confirmations`, membership rules, updated_at + "changed since confirmed" triggers, `rr_copy_legacy_plans()`. Additive; nothing reads the tables until the 2c switch-over. Undo: [`rollback_20261102000001.sql`](../supabase/migrations/rollback_20261102000001.sql). |
| [`verify_20261102000001.sql`](../supabase/migrations/verify_20261102000001.sql) | 2026-11-02 | One SELECT, 21 checks: structure + rules, every old plan item copied (Maybe → no date), every served period → a confirmation with its grocery list, outsider sees 0, member sees exactly their household. Re-run after each copy. |
| [`20261102000002_week_days.sql`](../supabase/migrations/20261102000002_week_days.sql) | 2026-11-02 (applied to prod 2026-11-02, PR #213; rehearsed on preview 2026-11-03) | PRD-008 P0.4 data (phase 2b-1, D8): `household_preferences.usual_days`, `week_days` + membership rules, `rr_valid_week_days()`. Additive; nothing reads it until 2b-2 (behind `VITE_NEW_PREP_TABLE`). Requires `20261102000001`. Undo: [`rollback_20261102000002.sql`](../supabase/migrations/rollback_20261102000002.sql) (run before 2a's rollback). |
| [`verify_20261102000002.sql`](../supabase/migrations/verify_20261102000002.sql) | 2026-11-02 | One SELECT, 15 checks: `usual_days` type/default/rule, the days rule's edge cases, `week_days` structure + rules + key, no anon access, outsider sees 0, member sees exactly their household. Write checks: [`rehearsal/05_week_days_checks.sql`](../supabase/rehearsal/05_week_days_checks.sql) (15 scenarios, preview only). |
| [`20261105000001_vault_ingredients_source.sql`](../supabase/migrations/20261105000001_vault_ingredients_source.sql) | 2026-11-05 (rehearsed on preview; on prod) | Recipe ingredients: adds `vault.ingredients_source` (`text` nullable, `'screenshot'` / `'estimated'`, CHECK `vault_ingredients_source_valid`). Additive; no existing row changes; vault RLS covers it. Verify: `verify_20261105000001.sql`. Undo: `rollback_20261105000001.sql`. |
| [`20261105000002_grocery_items_shop_amounts.sql`](../supabase/migrations/20261105000002_grocery_items_shop_amounts.sql) | 2026-11-05 (rehearsed on preview; on prod) | Grocery list shop amounts: adds `grocery_list_items.recipe_quantity` (`text` nullable) and `assumed` (`boolean` NOT NULL default `false`). Additive; existing rows show as before; item RLS covers both. Verify: `verify_20261105000002.sql`. Undo: `rollback_20261105000002.sql`. |
| [`20261107000001_vault_ingredients_source_page.sql`](../supabase/migrations/20261107000001_vault_ingredients_source_page.sql) | 2026-11-07 (rehearsed on preview; on prod) | Recipes read from their link: `vault_ingredients_source_valid` also allows `'page'`. Constraint only; no row changes. Apply before deploying the app that writes `'page'`. Verify: `verify_20261107000001.sql`. Undo: `rollback_20261107000001.sql` (sets `'page'` labels to `NULL`, lists kept). |
| [`20261108000001_cook_nights.sql`](../supabase/migrations/20261108000001_cook_nights.sql) | 2026-11-08 (rehearsed on preview 2026-11-07; applied to prod 2026-11-07, #236) | PRD-008 P0.5 data (phase 3a, Matt's nights): `cook_nights` + membership rules + 3 triggers; `household_members.display_name` + `rr_set_my_display_name()`. Additive; nothing reads it until 3b. Verify: [`verify_20261108000001.sql`](../supabase/migrations/verify_20261108000001.sql) (13 checks). Write checks: [`rehearsal/07_cook_nights_checks.sql`](../supabase/rehearsal/07_cook_nights_checks.sql) (19 scenarios, preview only). Undo: [`rollback_20261108000001.sql`](../supabase/migrations/rollback_20261108000001.sql). |
| [`20261114000001_planned_meals_add_on.sql`](../supabase/migrations/20261114000001_planned_meals_add_on.sql) | 2026-11-14 (rehearsed on preview 2026-11-14; on prod 2026-11-15, verify 9/9) | Meal shapes: `planned_meals.add_on` (text, optional, 1–80 chars) + `rr_mark_week_changed()` also watches it. No row changes; security rules unchanged. **Apply before deploying the app that reads it** (the Prep Table selects `add_on`). Verify: [`verify_20261114000001.sql`](../supabase/migrations/verify_20261114000001.sql) (9 checks + 1 info). Write checks: [`rehearsal/08_add_on_checks.sql`](../supabase/rehearsal/08_add_on_checks.sql) (16 scenarios, preview only). Undo: [`rollback_20261114000001.sql`](../supabase/migrations/rollback_20261114000001.sql). |
| [`20261205000001_week_ready.sql`](../supabase/migrations/20261205000001_week_ready.sql) | 2026-12-05 (rehearsed on preview 2026-12-05; on prod 2026-12-05) | Who's ready: `week_ready` (the "I'm done picking" sheet) + `week_changes` (change notes, written only by 2 new triggers on `planned_meals`) + reset trigger; five Prep Table tables added to the Realtime publication. Additive; no existing row changes. **Apply before deploying the app** (it reads both tables, but loads without them). Verify: [`verify_20261205000001.sql`](../supabase/migrations/verify_20261205000001.sql) (11 checks). Write checks: [`rehearsal/09_week_ready_checks.sql`](../supabase/rehearsal/09_week_ready_checks.sql) (24 scenarios, preview only). Undo: [`rollback_20261205000001.sql`](../supabase/migrations/rollback_20261205000001.sql). |
| [`20261222000001_ai_monthly_cap.sql`](../supabase/migrations/20261222000001_ai_monthly_cap.sql) | 2026-12-22 (rehearsed on preview 2026-12-22; on prod 2026-12-22, verify 7/7) | Monthly AI cap (ADR-006): `ai_usage`, `ai_cap_exempt` (seeded with "Our kitchen"), `ai_budget_reserve()`, `ai_budget_settle()`. Additive; no existing row changes. The app works without it, but AI is not capped until it is applied. Verify: [`verify_20261222000001.sql`](../supabase/migrations/verify_20261222000001.sql) (7 checks). Behavior checks: [`rehearsal/10_ai_cap_checks.sql`](../supabase/rehearsal/10_ai_cap_checks.sql) (20 scenarios, preview only). Undo: [`rollback_20261222000001.sql`](../supabase/migrations/rollback_20261222000001.sql). |
| [`20261228000001_household_look.sql`](../supabase/migrations/20261228000001_household_look.sql) | 2026-12-28 (rehearsed on preview 2026-12-28; **not yet on prod**) | Two looks: `households.look`, `'for-my-wife'` for "Our kitchen", `'recipe-rhythm'` for everyone else and every new household. Additive. **Apply before deploying the app that reads it**: without it every household, Sara's included, shows Recipe Rhythm. Verify: [`verify_20261228000001.sql`](../supabase/migrations/verify_20261228000001.sql) (4 checks). Behavior checks: [`rehearsal/11_household_look_checks.sql`](../supabase/rehearsal/11_household_look_checks.sql) (preview only). Undo: [`rollback_20261228000001.sql`](../supabase/migrations/rollback_20261228000001.sql). |
| [`20261229000001_delete_account.sql`](../supabase/migrations/20261229000001_delete_account.sql) | 2026-12-28 | PRD-010 2.2: `rr_delete_account(p_user_id uuid)`, SECURITY DEFINER, `service_role` only. Deletes an account in one step: a kitchen nobody is left in goes with everything in it; a shared one stays, with the account's id removed (or replaced by the person who stays where a row needs someone). The deleted kitchen's `ai_usage` moves to the memberless legacy household, so the shared $20 still counts it. **A new table with a column naming an account must be added here;** the verify's last check notices. No table changes. Rehearsed on preview; not yet on prod. |
| [`verify_20261229000001.sql`](../supabase/migrations/verify_20261229000001.sql) | 2026-12-28 | Read-only: 4 checks (function shape, who can run it, its owner may delete a sign-in, the account columns it knows). Undo: `rollback_20261229000001.sql`. |
| [`supabase/rehearsal/04_calendar_checks.sql`](../supabase/rehearsal/04_calendar_checks.sql), [`fingerprint_public.sql`](../supabase/rehearsal/fingerprint_public.sql) | 2026-11-02 | Preview-only: 27 scenarios (who can write, "changed since confirmed", re-running the copy) all undone; whole-`public` schema + data fingerprint for before/after-rollback comparison. |

## Related audit items + ADRs

- **AUDIT C3** — RLS coverage (this file's _Row Level Security Status_ section).
- **AUDIT H3** — schema documentation (this file).
- **AUDIT C2** — `.env.example` holding real credentials; only safe to ship
  as-is if every row above has `auth.uid() = user_id` RLS in place.
- **[ADR-001](../adr/ADR-001-planning-period-save-state.md)** — Planning period save state schema. Phase 1 (this migration) shipped 2026-04-19. Phases 2-7 (read path, write path, end-of-period UI, gap-day UI, calendar view, cleanup) are tracked in `RECIPE_TODOS.md`. The deprecated columns flagged on `meal_plans` above (`week_label`, `days`, `items`) will be dropped in Phase 7 after a stability window.

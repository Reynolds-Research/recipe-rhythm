# Recipe-Rhythm — Project Status

> **Single source of truth for "where are we?"** This file is updated as part of every PR that completes a PRD phase or a P-numbered requirement. If you find it stale, that itself is a bug — flag it in the next session and update it before doing anything else.
>
> Planning happens in Claude Cowork (Claude Desktop). Execution happens in Claude Code. This file is the bridge between the two surfaces.

**Last verified:** 2026-12-28, PRD-010 row only: phase 2 items 2.2–2.4 merged (#281), 2.7 built, not merged. Previous: 2026-12-23, PRD-010 row only: phase 1 merged (#265), first build on TestFlight, phone check owed. Previous: 2026-12-22 against `main` (`52b2a35`) for PRD-009 only: phase 1 merged (#259, `52b2a35`); phase 2 built in #260, not merged. Previous: 2026-11-07 against `main` (`c3e0374`) + prod (read-only) — PRD-008 phase 2 complete (ticked); phase 3 (Matt's nights) data on prod and screens merged; recipes read from their links. Previous: 2026-11-06.
**Maintained by:** whoever ships a PRD phase (Claude Code) — see "How this file is maintained" at the bottom.

> **📍 Roadmap:** Near-term sequencing of what to do *next* lives in [`docs/ROADMAP.md`](./ROADMAP.md) (created 2026-06-16, stability-first, ~3 sprints). This file (STATUS.md) remains the source of truth for what has *shipped*.

### Reconciliation 2026-10-30

No PRD phase shipped after `1e1177d`; `origin/main` has been unchanged since 2026-06-16 (`18b60cb`). What merged after the last verification, and what that changes here:

- **No phase moved.** #146 / #151 (roadmap + status reconcile, docs), #147 (PRD-006 doc), #149 (STATUS workflow), `e1d087a` (`lint:ds-allow` mechanism), `0443cb7` (PRD-005 loose-ends prompt), and Dependabot bumps.
- **#148 — weekly E2E workflow** (`.github/workflows/weekly-e2e.yml`, Mondays): runs Playwright, sends results to Gemini 2.5 Flash for analysis and emails a summary. Uses the `GEMINI_API_KEY` and email secrets.
- **⚠️ `main` is red on unit tests.** `7cebd16` bumped `react` to 19.2.7 without `react-dom` (still 19.2.6); 27 of 62 Vitest files now fail at import with "Incompatible React versions" (the 529 tests that load all pass). Nothing ran unit tests on PRs, so it went unnoticed. Fix tracked in `TASKS.md`.
- **Corrected here:** PRD-006 P0.8 (Bite δ, #89) merged 2026-05-05 — the at-a-glance row and section header still said "in PR #89". PRD-007 (authored June, committed in `b2b3455`) had no row. The 06-16 note below that `CLAUDE.md` says Tailwind 3.4 is stale — it says 4.3.

### Reconciliation 2026-06-16

`STATUS.md` had drifted ~2.5 weeks. Merged into `origin/main` since the previous verification (`7d71a52`) but not previously reflected here:

- **PR #135** (`c184979`) — **P0 crash fix:** `current_leftovers` view now excludes shortlisted (`is_shortlisted`) rows. Migration `20260530000002_current_leftovers_exclude_shortlist.sql` + paired verify. Bug fix (not a PRD phase), so no Shipped-line moved; recorded here for traceability.
- **PR #133 + #134** — already recorded under PRD-001 P1.6 below (JWT auth + per-user rate limiting + production config guard). ✅ No drift.
- **PR #118** (`1580f15`) — dependency bump: React 19.2.4 → 19.2.6.
- **PR #119** (`312a361` / `c4fa40e`) — **dependency bump: Tailwind CSS v3.4 → v4.** This is a major-version upgrade; `CLAUDE.md` still describes "Tailwind CSS 3.4" and should be updated. Verify the build + visuals against the v4 changes (Roadmap Sprint 1, item 1.6).

⚠️ Note: the current in-flight branch `chore/prd-002-p26-and-leftover-leak-e2e` is *behind* `origin/main` (its `package.json` still pins Tailwind 3.4.19 — it predates the v4 bump) and should be rebased before merge.

---

## At a glance

| PRD | Title | Overall status | Next thing to plan |
|---|---|---|---|
| PRD-001 | Recipe Vault & Cooking Record | ✅ **All P0 + P1.1 + P1.3 shipped** (v1.0) | P1.2 + P1.4–P1.6 nice-to-haves; not blocking anything |
| PRD-002 | Meal Planning | ✅ **All P0 + P1.2 shipped** | P1.1 + P1.3 nice-to-haves |
| PRD-003 | Grocery Tracking | 🟡 **Phase 1 partially shipped** (Bite C-1) | P1 polish (auto-regenerate prompt, individual-item edit, plain-text export, custom section order, source-recipe captions, staple override) |
| PRD-004 | Smarter Ingredient Filtering | ✅ **All P0 shipped** | P1 nice-to-haves (override review surface, frequency analytics, AI confidence, periodic re-classification) |
| PRD-005 | Mobile UX, Spacing & Typography | ✅ **All P0 + P1.1 shipped** (Phases 1–8 + lint guardrail + BrainstormMode decomposition) | P1.2–P1.5 nice-to-haves |
| PRD-006 | Structured Ingredients & Household Scaling | ✅ **All P0 shipped** (P0.1–P0.8; P0.8 = #89) | P1 nice-to-haves |
| PRD-007 | Mid-Period Leftovers | 📝 **Authored, no phase shipped** (verify against code before planning) | Plan Phase 1 |
| PRD-008 | Shared Household & Calendar Planning | 🚧 **Phases 1 and 2 shipped** (2 on prod 2026-11-06, #229; ticked 2026-11-07). Phase 3 (Matt's nights): 3a data on prod (#236), 3b screens merged (#237), 3c two-account Playwright handoff passing | 3c: a real week on two phones (after Matt's trip); then phase 4 (retire the old flow) |
| PRD-009 | Forage: add recipes as you find them | 🚧 **Phase 1 shipped** (#259). **Phase 2 built** (#260, not merged) | Sara's phone check (2.8) |
| PRD-010 | The iPhone app | 🚧 **Phase 1 merged** (#265, `ad31f50`); first build uploaded to TestFlight 2026-12-23. Phase 2 (ready for friends): 2.1 cap live (#264), 2.5 done (#279), 2.2–2.4 merged (#281, `a5d7018`; migration on prod), 2.7 forgot password built on `claude/project-thread-bmyzqv`, not merged | The phone check (1.7); 2.7 email setup + merge; 2.6 public link |

**PRD-009 Phase 2 — The Forage tab** (PR #260): `src/pages/AddRecipe/` (Find → Check → Saved) adds a recipe from screenshots, her own words, a link or a photo, then plans it. `/api/analyze-recipe` returns a name and reads a description; `src/lib/recipeDraft.js` turns any source into one draft, kept on the phone until saved. `App.jsx` keeps the screen running, hidden, on other tabs, so a reading or save carries on. Tabs: Forage, Cookbook, Prep Table, Calendar; the app opens on the Prep Table; the Cookbook's + opens Forage. The Log screen and the old long form are gone; the `meals` table stays. No migration. Owed: 2.8, Sara's phone check.

**PRD-009 Phase 1 — History comes from the plan** (PR #259, merged `52b2a35`): suggestions and "Last cooked" count dinners planned on past days as eaten, ticked or not, plus the old meal log. `loadPlannedHistory` and `lastCookedMap` in `src/lib/plannedMeals.js`. No migration.

**PRD-008 Phase 1 — Household** (PR #208, P0.1 + P0.2 + P0.9): `households` + `household_members` (one per account), `household_id` on the 8 kitchen tables, membership security rules via the `is_household_member` SECURITY DEFINER helper, sign-up trigger, shared household (Matt + his wife), `current_leftovers` security fix, app filters scoped by household (`src/lib/household.js`). Rehearsed on preview (apply → verify → roll back → fingerprint identical → apply). Applied to prod 2026-11-01; read-only checks: 44/44 setup checks pass, both accounts see the same 34 recipes / 7 plans, an outsider sees 0 rows. Rollbacks: `rollback_20261101000002.sql` then `rollback_20261101000001.sql`.

**PRD-008 Phase 2a — Calendar data** (P0.3 + P0.9 for P0.3; phase 2 split into 2a/2b/2c in TASKS.md): `planned_meals` (Maybe = no date) and `week_confirmations` with membership rules, a "changed since confirmed" trigger, and the admin-only, re-runnable `rr_copy_legacy_plans()`. Migration `20261102000001_calendar_data.sql` + verify + rollback. Rehearsed on preview from a fresh rebuild: verify 21/21, rehearsal scenarios 27/27, rollback fingerprint identical, second copy all zeros. **Not phase-complete:** nothing reads the tables until 2c; the copy runs for real at switch-over.

**PRD-008 Phase 2b-1 — Week data + helpers** (P0.4 data, D8; PR #213, `d4d3d4e`): `household_preferences.usual_days` (Sun–Thu default) and `week_days` (a changed week's own days) with membership rules; `src/lib/weekRange.js` and `src/lib/plannedMeals.js`. Migration `20261102000002_week_days.sql` + verify + rollback. Applied to prod 2026-11-02 (verify 15/15), then rehearsed on preview 2026-11-03: write checks 15/15, rollback fingerprint identical. **Not phase-complete:** the screens are 2b-2 / 2b-3, behind `VITE_NEW_PREP_TABLE`.

**PRD-008 Phase 2b-2 — Week screen behind the switch** (P0.4; PR #216 `c3c5d91`, drag-and-drop PR #218 `08500d3`): `src/pages/PrepTable/` (week tab with day buttons, ← / →, + add, ✨ suggest, Maybe tab, "Didn't get to these"; drag between days with swap; brand-orange cooked tick), `weekSuggest.js`, `featureFlags.js`. Off in production (`VITE_NEW_PREP_TABLE` unset); tried by both on phones through a preview deploy on real data. **Not phase-complete:** 2b-3 and 2c remain.

**PRD-008 Phase 2b-3 — Confirm the week + groceries** (P0.4 Confirm, P0.6; PR pending, branch `feat/prd-008-confirm-week`): "Confirm the week" stamps a `week_confirmations` row (Sun–Sat) and makes the week's list from exactly its meals (`/api/grocery-list`, unchanged); empty days told, never blocking; "changed since you confirmed" → Update list / Keep as is. `src/lib/weekGroceries.js`, `src/lib/groceryRecipes.js` (recipe-building moved out of `GroceryListBody`, unchanged), `WeekConfirm.jsx`, `GrocerySheet.jsx`. No migration (2a's tables, already on prod). **Not phase-complete:** 2c (switch-over) remains.

**PRD-008 Phase 3 — Matt's nights** (P0.5; #236, #237, 2026-11-07): `cook_nights` (whose night a date is, who handed it over, when) + `household_members.display_name` / `rr_set_my_display_name()` (migration `20261108000001`, rehearsed on preview, on prod); "Give to Matt" / "Matt's night" on the Prep Table, his "Your night · Pick something" with one ready suggestion, "Suggest the empty days" skips his nights, Confirm names his empty night, Settings → Your name. Two-account Playwright handoff (`e2e/handoff-two-accounts.spec.js`) passes. **Not phase-complete:** a real week on two phones.

**PRD-008 Phase 2c — Switch-over** (P0.3 copy for real, P0.4, P0.6; PR pending, branch `feat/prd-008-switch-over`): behind `VITE_NEW_PREP_TABLE`, the Calendar tab (`loadCalendarRange`, "Confirmed week" shading), Preferences' rule check (`loadUpcomingMeals` / `removeMeals`: uncooked meals from today on) and the grocery sheet ("Added by you", kept by Update list) read `planned_meals`. No sharing or tick-offs on the new list (Matt, 2026-11-06: she orders online). Lockout explorer on the new screens 4/4. Copy SQL with the Nov 1–5 skip rehearsed on preview (`supabase/rehearsal/06a–06c`, 9/9, negative control fails 3). No migration. **Not phase-complete** until the copy has run on prod and production is built with the switch on.

**PRD-006 doc authored 2026-05-04** ([`docs/prds/PRD-006-structured-ingredients-and-household-scaling.md`](./prds/PRD-006-structured-ingredients-and-household-scaling.md)) — closes the documentation gap previously flagged here. Retroactively captures the problem statement, P0.1–P0.6 scope (shipped), and P0.7 / Bite γ (shipped in PR #86). P0.8 / Bite δ wires structured-ingredient quantities through to the grocery-list prompt (PR #89).

---

## Cross-cutting — Information Architecture

Nav simplification work that doesn't belong to any one PRD.

### Shipped

- [x] **Groceries → Prep Table sheet** (PR #87, commit `7da022b`): folded the Groceries tab into a bottom sheet inside Prep Table, opened from the existing post-Serve action row. Removed `handleDownloadList` (pre-PRD-003 TXT export) as dead code. Bottom nav reduced from 6 tabs to 5 (Log, Prep Table, Calendar, Cookbook, Settings).

- [x] **Settings + Sign-out → top-right menu** (PR #TBD, commit `TBD`): replaced the standalone sign-out icon with a Menu icon that opens a bottom sheet containing Settings and Sign out. Removed the Settings entry from the bottom nav. Bottom nav reduced from 5 tabs to 4 (Log, Prep Table, Calendar, Cookbook).

### Pending

- [ ] **Remove the `page === 'grocery'` branch from `App.jsx`** — follow-up after a grace period (1 release). Removes `src/pages/GroceryList/index.jsx` page-level shell entirely; `GroceryListBody` stays as the canonical surface.

---

## PRD-001 — Recipe Vault & Cooking Record

[`docs/prds/PRD-001-recipe-vault-and-cooking-record.md`](./prds/PRD-001-recipe-vault-and-cooking-record.md) · **v1.0** · ✅ Complete (P0 + P1.1)

### Shipped

- [x] **Phase 1** (PR #25, P0.1–P0.4): `meals.vault_id` link, `pg_trgm` extension, `vault_fuzzy_match` RPC, LogMode auto-link + disambiguation UI, promote-to-Cookbook back-link.
- [x] **P1.1** (PR #29): `vault.family_rating` column + tap-to-rate stars.
- [x] **Phase 2** (PRs #30, #32, #33, P0.5–P0.7): vault soft-delete via `deleted_at`, centralized enum lists in `src/lib/constants.js`, `vault_options` table replacing `vault_extra_*` localStorage.
- [x] **Phase 3** (PRs #35, #36, P0.8–P0.9): Spoonacular cleanup; wildcards now sourced from `/api/swap-suggestions`. `Vault.jsx` decomposed into `Vault/{index, RecipeForm, RecipeCard, ChipPicker}.jsx` + `useVault.js`.

### Shipped (P1.x)

- [x] **P1.3** (PR #TBD, commit `TBD`): "Last cooked" badge on Vault cards. Single batched `meals` query joined client-side to vault rows in `useVault.fetchRecipes`. New `formatLastCooked` helper in `dateUtils.js` renders the relative phrase (today / yesterday / N days / N weeks / N months / over a year ago). Recipes never cooked render no badge — silence is the right default for "no signal."

### Pending

- [ ] P1.2 — Per-meal note prompt nudge ("How was it?")
- [ ] P1.4 — Voice dictation in Vault entry
- [ ] P1.5 — Bulk-link cleanup tool (retroactive fuzzy-match for old `meals.vault_id IS NULL` rows)
- [x] **P1.6** (PR #133, commits `b0355ff` + `bcaac5a`): JWT auth + per-user rate limiting on all `/api/*` endpoints. `verifyAuth.js` (anon-key `getUser`), `rateLimit.js` (Postgres UPSERT via `increment_api_rate_limit` RPC), `apiClient.js` (client-side Bearer header injection). Limits: 20 req/min/user for `analyze-recipe` (Sonnet), 60 for all Haiku endpoints.
- [x] **P1.6 hardening** (PR #134, commit `48710ed`): `api/_lib/assertProductionConfig.js` — fail-fast guard that throws at Vercel cold-start (not silently per-request) when required env vars are absent in production. Wired into `verifyAuth.js` and `supabaseAdmin.js`; 35 new tests.
- [ ] P2.1–P2.5 — Future considerations (OCR, JSON-LD scraping, per-member preferences, insights dashboard, structured ingredients — last of which is largely covered by PRD-006)
- [ ] **api_rate_limits cleanup cron** — Supabase scheduled function to run `DELETE FROM api_rate_limits WHERE window_start < now() - interval '1 day'` nightly. Table stays tiny without it (2 users × 5 endpoints), but add when convenient.

---

## PRD-002 — Meal Planning

[`docs/prds/PRD-002-meal-planning.md`](./prds/PRD-002-meal-planning.md) · **v0.1** · ✅ All P0 shipped

### Shipped

- [x] **Phase 1** (commit `e11b406`, P0.10 + P0.11): audit U3 (last-week mapping respects period boundaries) + audit U8 (timezone-naive date handling, `formatLocalDate` helper).
- [x] **Phase 2** (PRs #40–#43, P0.4 + P0.5 + P0.8 + P0.9): `vault.prep_time_minutes` column + chip-bucket form, `family_rating` boost + `prep_time` penalty in scoring, exclude-prior-batch in regenerate/swap, AI candidates mixed into score-sorted batch.
- [x] **Phase 3** (PRs #50–#53, P0.1 + P0.2 + P0.3 + P0.12): `household_preferences` table + data layer, preferences settings page, recommender hard-filters by preferences, warn-on-conflicts when prefs invalidate active-period meals.
- [x] **Phase 4** (PRs #45 + #47, P0.6 + P0.7): "Maybe" / shortlist state on `meal_plan_items`, tap-a-day → bottom-sheet picker.

### Shipped (P1)

- [x] **P1.2** (PR #95, commit `a842fe1`): Lock-in feedback after Serve. "Serve This Plan" now opens a confirmation bottom sheet showing a compact plan summary and three actions: 👍 Looks great (commits with `served_feedback='positive'`), 👎 Lock in anyway (commits with `served_feedback='negative'`), ✏️ Let me adjust (dismisses sheet, no commit). Haptic trigger moved from sheet-open to actual commit. Migration `20260506000002` adds `meal_plans.served_feedback text CHECK (IN ('positive','negative'))`.

### Pending

- [ ] P1.1 — Per-day filter chips in candidate sheet
- [ ] P1.3 — Pantry-aware nudge lite (leftover protein bonus)
- [ ] P1.4 — Maybe tray sort options
- [ ] P1.5 — Preference presets ("Vegetarian Tuesday")
- [ ] P1.6 — AI suggestion novelty dial

---

## PRD-003 — Grocery Tracking

[`docs/prds/PRD-003-grocery-tracking.md`](./prds/PRD-003-grocery-tracking.md) · **v0.1** · 🟡 Phase 1 partially shipped

### Shipped

- [x] **P0.1** (PR #72): `grocery_lists` + `grocery_list_items` schema with RLS.
- [x] **Shop amounts + "Assumed you have"** (PRs #225 + #226, 2026-11-06; TASKS item, not a PRD row): `grocery_list_items.quantity` = what to buy in store units, new `recipe_quantity` + `assumed` (migration `20261105000002`); the Prep Table's grocery sheet shows "Recipes use …" where it differs and a collapsed "Assumed you have" group (Add / Always have → `household_preferences.pantry_staples`). The old Groceries tab shows the buy amounts; assumed items appear there as plain lines until the switch-over.
- [x] **P2.5a Send to Whole Foods** (PR #258, 2026-12-22): button at the bottom of the grocery sheet hands the list to a Whole Foods cart on Amazon; `src/lib/amazonHandoff.js` + `WholeFoodsBar.jsx`. No database or API change. Matt reports Sara's phone try went very well.
- [x] **P0.3** (PR #72): `/api/grocery-list` Haiku 4.5 endpoint (+ Vercel mirror).
- [x] **P0.4** (PR — see commit `af9479d`, "Bite C-1"): `GroceryList` page + nav entry + post-Serve CTA.
- [x] **P0.5** (same Bite C-1): Generate / Regenerate action wired up.
- [x] **P0.12** (same Bite C-1): lists scoped to a `meal_plan_id`.
- [x] **Fix** (commit `1a5ab3d`): unblock pre-serve meal picks + ingredient-less vault recipes.
- [x] **P0.6** (assumed, surface in `GroceryList` page): section grouping + canonical section enum. *Confirm this is fully implemented before declaring done.*
- [x] **P0.8** (assumed, basic toggle in `GroceryList` page): mark item bought toggle. *Confirm.*
- [x] **P0.2** (PR #90, commit `b8881ec`): `household_preferences.pantry_staples text[]` column + Settings UI section + grocery-list wiring. Lists generated after a staple is added skip any line item matching by case-insensitive substring.
- [x] **P0.7** (PR #91, commit `c1b83eb`): ad-hoc grocery-item add. Text input pinned to the bottom of the grocery list inserts a row with `is_adhoc=true`, `section='Other'`, `quantity=null`. Renders alongside AI-generated items in the Other section. Frontend-only — `is_adhoc` column already in place from P0.1 migration.

- [x] **P0.11 + P0.9 + P0.10** (PR #93): added `react-router-dom` v7 with two routes — `/` (existing App, page-state routing inside it preserved) and `/share/grocery/:token` (public read-only view). Share button on the grocery list opens a bottom sheet that generates a `crypto.randomUUID()` token, stores it on `grocery_lists.share_token`, and offers copy / revoke. Public route uses the same supabase client (anon key + existing public-share RLS policies from P0.1) and persists spouse-side check-offs in localStorage keyed by token. Vercel SPA rewrite added so non-API paths fall through to `/index.html`. Bottom-nav-to-NavLink conversion deferred — out of scope for this PR.

### In progress / pending

- [ ] All P1 polish (auto-regenerate prompt, individual-item edit, plain-text export, custom section order, source-recipe captions, staple override)

> ⚠️ **Verification needed:** the "Bite C-1" naming in commit `af9479d` implies more bites are coming for Phase 1. Check whether P0.6 / P0.8 are fully shipped or partial before relying on this status.

---

## PRD-004 — Smarter Ingredient Filtering

[`docs/prds/PRD-004-smarter-ingredient-filtering.md`](./prds/PRD-004-smarter-ingredient-filtering.md) · **Draft** · ✅ All P0 shipped

### Shipped

- [x] **Phase A — Foundation** (PR #54, commit `78b2f9c`): `vault.ingredients_classified jsonb` column, `/api/classify-ingredients` Haiku 4.5 endpoint, bulk backfill script (P0.1 + P0.2 + P0.3).
- [x] **Phase B — Validation gate** (PR #56 + #59, commits `5d860a0`, `5c6c22b`, `281fdd0`): ground-truth fixture, accuracy eval script, prompt tuning loop (P0.4 + P0.5 + P0.6).
- [x] **ADR-003 — Implied-meat dish-name filter** (commit `5732c8f`): app-layer dish-name keyword check in `passesPreferences` for vegetarian / vegan / pescatarian. (Adjacent to PRD-004, not on the phase plan; doesn't block Phase C.)
- [x] **Phase C — Filter behavior change** (PR #85, commit `d43260b`, P0.7 + P0.8 + P0.9): `passesPreferences` gates excluded-ingredient matches on `essentiality === 'essential'`; `/api/analyze-recipe` auto-classifies on save so new recipes never have `NULL` `ingredients_classified`; Preferences UI explains the new behavior.

- [x] **Phase D — Override UI** (PR #92, P0.10 + P0.11 + P0.12): expanded recipe cards now render every classified ingredient as a tappable essentiality badge. Tap flips essentiality and stamps `source: 'user'`. The `useVault.reExtractIngredients` path and the bulk backfill script both merge fresh AI classifications with existing user overrides via `src/lib/classificationOverrides.js` so user overrides survive re-classification.

### Pending

- [ ] All P1 polish (override review surface, override-frequency analytics, AI confidence score, periodic re-classification cron).

---

## PRD-005 — Mobile UX, Spacing & Typography

[`docs/prds/PRD-005-mobile-ux-spacing-typography.md`](./prds/PRD-005-mobile-ux-spacing-typography.md) · **v0.1** · ✅ All P0 shipped (Phases 1–8)

### Shipped

- [x] **Phase 1** (commit `b5f877e`, P0.1–P0.3): documented spacing / typography / contrast rules in `docs/architecture.md`.
- [x] **Phase 1** (commits `3417d3b`, `8700637`, P0.4): expanded design-system primitives in `index.css`; `.btn-primary` switched to `bg-brand-600` for AA contrast.
- [x] **Phase 2** (commits `ba1e0a2`, `3b1dde7`, P0.5): app-shell refactor — `.btn-icon` for sign-out, nav contrast bump, Vault `+` button moved into header content (collision fix).
- [x] **Phase 3** (PR #65, commits `8c1982b` + `93f2d91` + `a6ff10d` + `e6154e7`, P0.6): Vault primitive adoption + banned-class sweep across `ChipPicker`, `RecipeCard`, `RecipeForm`, `index`.
- [x] **Phase 4** (PR #66, commits `71b09f0` + `42565dd`, P0.7): BrainstormMode + DayPicker primitive adoption + banned-class sweep.
- [x] **Phase 5** (PR #67, commit `42434a7`, P0.8): LogMode primitive adoption + banned-class sweep.
- [x] **Phase 6** (PR #68, commit `34b7b39`, P0.9): Calendar primitive adoption + dropped cell preview text.
- [x] **Phase 7** (commits `2ce3610` + `5ed23ba`, P0.10 + P0.11): Settings centered-header pattern; primitive adoption across remaining shared components.
- [x] **Phase 8** (PR #70, commit `7c18101`, P0.12): CI design-system lint guardrail.
- [x] **Follow-up** (PR #71, commit `4b585a8`): banned-class sweep in DateRangePicker + MealNameConfirmSheet.

### Shipped (P1)

- [x] **P1.1** (PR #97, commits `4da1b6d`–`66b332d`): Decomposed `BrainstormMode.jsx` (~1,600 lines) into `BrainstormMode/{index, LastWeekCard, MealPlanCard, SortableMealItem, MaybeShortlist, useBrainstorm}`. Test file moved and paths updated; all 31 tests pass.

### Pending

- [ ] P1.2 — `/dev/styleguide` route showing every primitive in isolation.
- [ ] P1.3 — Standardized haptic feedback across pages.
- [ ] P1.4 — Skeleton loaders replacing "Loading…" gray text.
- [ ] P1.5 — Empty-state illustrations using `ChefKnife` SVG.

---

## PRD-006 — Structured Ingredients & Household Scaling

[`docs/prds/PRD-006-structured-ingredients-and-household-scaling.md`](./prds/PRD-006-structured-ingredients-and-household-scaling.md) · **Draft v0.2** · ✅ P0.1–P0.8 shipped (P0.8 = #89, merged 2026-05-05)

### Shipped

- [x] **Phase 1 — Bite α** (PR #75, commit `103eb1c`, P0.1 + P0.2 + P0.3): schema migration (`vault.ingredients_structured jsonb`, `vault.servings int`, `household_preferences.adults`, `household_preferences.children`, CHECK constraint), shared `/api/analyze-recipe` handler at `api/_lib/analyzeRecipeHandler.js`, servings fallback chain (AI → caller default → hardcoded 4) with `servings_inferred` flag.
- [x] **Bite α follow-ups** (PR #76, commit `cd25f99`): scope `cooking_method` to dish-level technique; (commit `dfc3a12`): backfill script category-array selection fix.
- [x] **Phase 2 — Bite β** (PR #77, commit `1e2c518`, P0.4 + P0.5): bulk backfill script (`scripts/backfill-structured-ingredients.mjs`) + household-size preferences UI in Settings. Backfill registered as npm script in PR #79 (commit `610bf9d`): `npm run backfill:structured-ingredients`.
- [x] **Phase 3 — Path D1** (PR #78, commit `096778d`, P0.6): chip-grounded ingredient re-extraction with explicit `userChips` parameter on `/api/analyze-recipe`. Truth-hierarchy refinement (PR #80, commit `b5af1eb`): explicit ordering in the prompt — recipe URL/name = primary source for ingredients; user chips = authoritative for categorical attributes; never fabricate ingredients to fit a chip.

- [x] **Phase 4 — Bite γ** (PR #86, commit `c688c6e`, P0.7): grocery-list endpoint accepts `householdSize` + per-recipe `servings`; prompt scales quantities by `(householdSize / servings)` per recipe-line and consolidates after scaling. Recipes with `servings IS NULL` fall back to 4. Original Bite γ also covered a re-parse-on-edit trigger; that half was descoped 2026-05-05 (see PRD-006 §6 "Scope changes after authoring") because the assumed `vault.ingredients text[]` column never existed.
- [x] **P0.7 amended — never scale down** (PR #226, 2026-11-06): the grocery multiplier is `max(1, household ÷ servings)`, worked out in code (`scaleFactor`) and stated per recipe in the prompt; they cook recipes whole and eat leftovers (Matt).
- [x] **Phase 5 — Bite δ** (PR #89, commit `31c8fe8`, P0.8): grocery-list page formats each ingredient string with the AI-extracted quantity inline (`"olive oil: 2 tbsp"`) when `vault.ingredients_structured` is populated, falling through to `ingredients_classified` names and then chip arrays. Prompt updated to use provided quantities as the scaling baseline. Also fixes a latent bug where `main_carb` (a single string) was spread into characters in the chip-fallback path. No API contract change.

### Pending

- [ ] All P1 polish (per-ingredient inline editing, reparse latency UX, kid-vs-adult scaling refinement, Path D2+).

---

## How this file is maintained

1. **When you finish a PRD phase or a P-numbered requirement**, update this file in the same PR that ships the work:
   - Move the relevant line from "Pending" to "Shipped" in the right PRD section.
   - Note the PR number and the commit hash if helpful.
   - Update the "Last verified" line at the top with today's date and the latest commit hash.
2. **At the start of every Cowork planning session**, the planner reads this file first and runs `git log --oneline -20` to confirm it matches reality. If they don't match, the session starts by reconciling — not by planning new work.
3. **At the start of every Claude Code execution session**, the executor reads this file alongside `CLAUDE.md` to understand current state before touching anything.
4. **Outdated `STATUS.md` is a release blocker.** Treat it the same as outdated `docs/schema.md` — if a reviewer notices drift, the PR doesn't merge until both are reconciled.

If this file ever falls out of sync (because a PR forgot to update it), recover by:

```bash
git log --oneline --since="2 weeks ago" | head -50
# Cross-check each PRD-tagged commit against the relevant PRD section.
```

…then update this file and call out in the next PR description that you reconciled drift.

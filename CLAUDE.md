# Claude Code Project Memory — Recipe-Rhythm

> Read this file first at the start of every session. It tells you what this codebase is, how it's organized, and the conventions to follow. If a user-supplied prompt in `docs/prompts/` references files or patterns you don't recognize, **start here**, then read the prompt.

## What this app is

Recipe-Rhythm is a mobile-first meal-planning, grocery-tracking, and recipe-storage app for a single household. Since PRD-008 phase 1, **the household owns the kitchen data**: every kitchen table has `household_id` (security rules check membership via `public.is_household_member`), and `user_id` means "who added it". App queries scope by household through `getHouseholdId()` in `src/lib/household.js`. Deliberate per-person exception: `plan_drafts` (until PRD-008 phase 4).

The app has three primary user-facing surfaces:
- **Vault** (`src/pages/Vault/`) — the recipe library; chip-picker categorical tagging, search, ratings. Decomposed in PRD-001 P0.9 into `index.jsx` (page shell), `RecipeCard.jsx` (list row and editor), `RecipeDetailsFields.jsx` (a new recipe's tags, used by Forage), `ChipPicker.jsx` (the picker), `useVault.js` (data hook + Supabase calls). `App.jsx` imports the default export from `./pages/Vault` — Vite resolves to `Vault/index.jsx`.
- **Forage** (`src/pages/AddRecipe/`) — add a recipe as she finds it (PRD-009): Find → Check → Saved, from screenshots, her own words, a link or a photo. Named `AddRecipe` in code; "Forage" is only the tab's label. It replaced the Log screen (LogMode) in PRD-009 phase 2; the `meals` table keeps the old entries. The app opens on the Prep Table.
- **Prep Table** (`src/pages/PrepTable/`) — the meal-planning surface (PRD-008): a Sun–Sat week of dated meals (`planned_meals`), ✨ suggest, drag between days, Maybe list, "Didn't get to these", Matt's nights (`cook_nights`), Confirm the week + grocery sheet. The old period-based BrainstormMode was retired in PRD-008 phase 4.

## Tech stack (verified against `package.json`)

- **Frontend:** React 19.2, Vite 8, Tailwind CSS 4.3, lucide-react, framer-motion, react-modal-sheet, @dnd-kit/core + @dnd-kit/sortable
- **Backend:** Supabase (DB + Auth + Storage) with owner-scoped RLS on every table; local Express proxy at `api-server.mjs`; Vercel serverless mirror at `api/` (keep both in sync)
- **AI:** `@anthropic-ai/sdk` 0.93. Endpoints: `/api/analyze-recipe` (Sonnet 4.6) for recipe parsing; `/api/swap-suggestions`, `/api/grocery-list`, `/api/classify-ingredients`, `/api/normalize-meal-name` (all Haiku 4.5). Each Express route in `api-server.mjs` has a Vercel mirror in `api/` — keep both in sync.
- **iPhone app (PRD-010):** Capacitor 8 (`ios/`, `capacitor.config.json`) framing the live website, so web merges reach phones without a new build; `src/lib/nativeApp.js` holds what differs inside it. Keep `@capacitor/*` on 8 until the repo is on Node 24.
- **Testing:** Vitest 4 + React Testing Library + `@testing-library/user-event` (unit/integration); Playwright (e2e)
- **Routing:** `App.jsx` uses `page` state + conditional rendering inside a single `react-router-dom` catch-all route (the public share route was retired in PRD-008 phase 4).
- **No TypeScript.** JS only.

## Repo layout

- `src/pages/` — top-level surfaces: AddRecipe (Forage), Vault, PrepTable
- `src/components/` — shared UI: CalendarView, Preferences, MealNameConfirmSheet, Auth, Logo, ChefKnife
- `src/lib/` — non-UI utilities: `supabase.js` (client), `household.js`, `plannedMeals.js`, `weekRange.js`, `weekSuggest.js`, `weekGroceries.js`, `cookNights.js`, `recommendations.js`, `analyzeRecipe.js`, `recipeDraft.js`, `looks.js` (the two looks: "For My Wife" for Matt and Sara's household, "Recipe Rhythm" for everyone else; never write the app's name in a screen, use `useLook()`)
- `src/hooks/` — custom hooks: `useSpeech.js`, `useHaptics.js`, `useLook.js`
- `src/lib/__tests__/` and `src/pages/__tests__/` and `src/components/__tests__/` — Vitest tests, colocated next to what they test
- `e2e/` — Playwright end-to-end tests
- `supabase/migrations/` — timestamp-prefixed SQL migrations + a `verify_<timestamp>.sql` alongside each
- `supabase/audits/` — RLS verification + remediation SQL
- `docs/prds/` — Product Requirements Documents (the source of truth for product scope)
- `docs/adr/` — Architecture Decision Records
- `docs/prompts/` — Claude Code prompts authored by Claude.ai for specific phases of work
- `docs/schema.md` — running schema reference; update with every migration
- `docs/architecture.md` — high-level architecture overview
- `api-server.mjs` — local-dev Express proxy holding the Anthropic key
- `api/` — Vercel serverless port of the proxy (keep in sync with `api-server.mjs`)
- `scripts/` — one-off and admin Node scripts: backfill jobs (`backfill-structured-ingredients.mjs`, `backfill-ingredients-classification.js`), classification eval tooling (`build-classification-truth-set.js`, `eval-classification-accuracy.js`), and git-hooks installation (`install-git-hooks.sh`). Some are wired up as npm scripts in `package.json` (e.g. `npm run backfill:structured-ingredients`).
- `docs/NORTH-STAR.md` — the product goal, checkable success criteria and non-goals. The monthly PRD-drift audit checks against it.
- `TASKS.md` — the single next-work list, each item with a **Done when**. `docs/ROADMAP.md` is superseded as a work list.
- `docs/SESSION-LOG.md` — one row per session, newest on top; the handoff.
- `docs/STATUS.md` — the canonical "where are we?" document. Single source of truth for which PRD phases have shipped vs. are pending. **Read this immediately after CLAUDE.md at the start of every session.** Updated as part of every PR that completes a PRD phase (see "Status etiquette" below). Replaces the legacy `RECIPE_TODOS.md`, which has been retired and should not be referenced.

## PRDs (the source of truth for what to build)

When working on a feature, **read the relevant PRD first**. Do not invent requirements that aren't in the PRD. Always cross-reference against `docs/STATUS.md` to know which phases of each PRD have already shipped.

1. [PRD-001 — Recipe Vault & Cooking Record](docs/prds/PRD-001-recipe-vault-and-cooking-record.md) — dependency root for 002 and 003.
2. [PRD-002 — Meal Planning](docs/prds/PRD-002-meal-planning.md)
3. [PRD-003 — Grocery Tracking](docs/prds/PRD-003-grocery-tracking.md) — includes the share-link primitive.
4. [PRD-004 — Smarter Ingredient Filtering](docs/prds/PRD-004-smarter-ingredient-filtering.md) — with ADR-002 and ADR-003.
5. [PRD-005 — Mobile UX, Spacing & Typography](docs/prds/PRD-005-mobile-ux-spacing-typography.md) — hygiene only; owns the `lint:ds` guardrail.
6. [PRD-006 — Structured Ingredients & Household Scaling](docs/prds/PRD-006-structured-ingredients-and-household-scaling.md)
7. [PRD-007 — Mid-Period Leftovers](docs/prds/PRD-007-mid-period-leftovers.md)

Later: PRD-008 (household and calendar), PRD-009 (Forage), [PRD-010 — The iPhone app](docs/prds/PRD-010-iphone-app.md).

What has shipped per phase is in `docs/STATUS.md` — never in this file, so it can't go stale here.

ADRs ([`docs/adr/`](docs/adr/)): ADR-001 planning-period save state · ADR-002 ingredient classification · ADR-003 implied-meat dish-name filter · ADR-004 server-side AI response cache (adds `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` to the API server) · ADR-005 recipe API buy-vs-build · ADR-006 monthly AI spending cap (every AI call goes through `api/_lib/aiBudget.js`; a new model needs a price there).

## Workflow conventions

This repo uses a **two-surface workflow**:
- **Claude.ai or Cowork** (planning surface) authors PRDs, ADRs, and prompts. Outputs land in `docs/prds/`, `docs/adr/`, `docs/prompts/`.
- **Claude Code** (executor — that's you) reads a prompt from `docs/prompts/`, produces commits + tests + migrations, opens a PR.

When given a prompt file, follow it literally. If something in the prompt doesn't match the codebase, **stop and ask the user** rather than guessing or improvising.

## Branch lifecycle

1. **Each phase of a PRD goes on its own branch.** Common naming: `feat/<short-name>`, `fix/<short-name>`, or the auto-generated `claude/<random-name>` Claude Code uses for worktrees.
2. **Open a PR.** Let CI and Supabase Preview Branch (if configured) run. Merge via GitHub UI.
3. **Migrations apply to live Supabase manually**, by the user, via the Supabase SQL Editor. Claude Code does NOT have access to the live (prod) database, but **does** have the `Supabase Preview Rehearsal` connector (writable) and the `Supabase Prod Read Only` connector (reads only) — use them for verification before the prod hand-off (see "MCP-powered verification" below). When a prompt reaches the prod-application step, that's a hand-off — print clear instructions and wait.
4. **After merge, clean up immediately:** delete the branch locally and remotely, run `git worktree prune`. The next session should start from a clean `main`.

## Cross-branch / cross-worktree reading

When you need to read content from a different branch or a worktree, **do not try to access worktree paths directly** (`.claude/worktrees/<name>/...`). Worktrees frequently end up in a "prunable" state and behave inconsistently across sessions. Instead, use git history:

```
git show <branch-or-ref>:<path-from-repo-root>
```

For example: `git show origin/feat/phase-2-data-hygiene:supabase/migrations/20260426000001_vault_soft_delete.sql`. This works regardless of worktree state and never requires checking out a different branch.

To compare branches: `git diff main..other-branch -- <path>`.

## Migration etiquette

- **Idempotent always.** Use `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`. Re-running a migration must be a no-op.
- **`CREATE OR REPLACE FUNCTION` does NOT replace if the signature changes.** If you're modifying a function's `RETURNS TABLE` columns or parameter list, prepend `DROP FUNCTION IF EXISTS <name>(<param-types>);` before the CREATE.
- **Pair every migration with a verify SQL file** in the same directory: `verify_<timestamp>.sql`. Read-only checks that confirm the migration applied correctly.
- **Document every column / table change in `docs/schema.md`** — update column reference tables and the migrations log table at the bottom.
- **RLS for every new table.** Kitchen tables get `household_id uuid NOT NULL DEFAULT public.current_household_id()` and the four `<table>_*_household` membership policies from `20261101000002_household_security_rules.sql` (insert also checks `user_id = auth.uid()`). Per-person tables (e.g. `api_rate_limits`) stay owner-scoped on `user_id`. Never ship a table without RLS.
- **Every schema or security migration ships a tested undo** (PRD-008 D9): `rollback_<timestamp>.sql`, rehearsed on preview (apply → verify → roll back → verify old state → apply) before prod. Prod has drifted from the repo's migration files, so rebuild preview from prod's catalog (see `supabase/rehearsal/`). Verify files are ONE combined SELECT — the SQL Editor only shows the last result.

## Status etiquette

- **Every PR that completes a PRD phase or a P-numbered requirement MUST update `docs/STATUS.md`** in the same PR. Move the relevant line from "Pending" to "Shipped" in the right PRD section, note the PR number and commit hash, and bump the "Last verified" line at the top.
- **Outdated `docs/STATUS.md` is a release blocker** — treat it the same as outdated `docs/schema.md`. If a reviewer notices drift between the file and what actually shipped, the PR doesn't merge until both are reconciled.
- **At the start of every session, read `docs/STATUS.md` immediately after this file**, then run `git log --oneline -20` to spot-check that the file matches reality. If they don't match, reconciling is the first task — not the work that was originally requested.
- **Bug-fix or refactor PRs that don't complete a PRD phase do not need to touch STATUS.md** — only phase-completing or P-numbered work.

## Definition of done

An item from `TASKS.md` (or a PRD phase) is done only when all of these hold. Until then, don't tick it,
don't move it to Shipped in STATUS.md, and say "not done" in the PR.

1. **Every acceptance criterion is covered:** each AC row (PRD table or the item's **Done when**) is
   cited in the PR body next to the test or `verify_<timestamp>.sql` that would fail if it broke.
2. **CI is green:** the `CI` workflow (Vitest + build) on the PR. Don't merge on red.
3. **The `reviewer` subagent passed:** run it in a fresh context (`.claude/agents/reviewer.md`, give it
   the PRD id + phase or the TASKS item) and paste its `Reviewer verdict: PASS` table into the PR.
   You don't grade your own work; a FAIL goes back to step 1.
4. **Records updated:** STATUS.md (phase-completing work), `docs/schema.md` (migrations), and one row in
   `docs/SESSION-LOG.md` with the next item, so the next session starts clean.

One item per session. If an item turns out bigger than one session, split it in `TASKS.md` first.

## MCP-powered verification (preview branches & deployments)

This repo is configured with two MCP connectors that Claude Code SHOULD reach for proactively as part of the standard workflow — not wait to be asked.

**Supabase MCP** — two connectors since 2026-11-03: **`Supabase Preview Rehearsal`** (the preview project `hhnlkvuifmcwpdetlyrn`, writable, no approval pop-up) and **`Supabase Prod Read Only`** (`recipe-app`, logs in as `supabase_read_only_user`, read-only transactions). Check which one you're calling before any write. With the preview connector, Claude can:
- Apply pending migrations to the rehearsal preview project (it already exists — don't create new branches; this connector is scoped to that one project and can't).
- Run the paired `verify_<timestamp>.sql` against the preview and report results.
- Run read-only `SELECT` queries to spot-check RLS policies (e.g. confirm a query as user A can't see user B's rows).
- Pull logs to diagnose Edge Function or query errors.

Claude does NOT apply migrations to the live (prod) database — the prod connector can't (read-only), so that hand-off stays with the user via the Supabase SQL Editor. Use the prod connector for read-only checks only, e.g. comparing preview against prod before a rehearsal. If either connector is missing from your tool list, stop and tell the user — never fall back to another Supabase connection. If the preview project is ever replaced, its id changes: the user updates the connector URL, then this file.

**Vercel MCP** — for preview deployments. Claude can:
- Check the status of the PR's preview deployment.
- Read **build logs** when a deploy fails — try to fix the build before pinging the user.
- Read **runtime logs** to diagnose API errors against the preview URL.

### Project identifiers & smoke-test setup

When calling Supabase or Vercel MCP tools, use these IDs (the names don't always match the repo name):

- **Supabase project:** `recipe-app` — id `mbhgornybnedsloqzdhz`. Note: the project is named `recipe-app`, not `recipe-rhythm`.
- **Vercel project:** `recipe-rhythm` — id `prj_OhbZ2aF7RhBz2PwIt6Yj1kgPFu2m`, team `Reynolds-Family-Projects` (id `team_7XvRfk9YMr0q7AbaNMkgJRdr`).
- **Production URL:** https://recipe-rhythm.vercel.app
- **Preview URLs:** generated per-PR by Vercel; fetch via the Vercel MCP rather than guessing the URL.

For end-to-end smoke testing (logging into the app, clicking through the UI), a dedicated test user exists. Credentials are stored in `.claude/test-credentials.md` (gitignored, local only). If that file is missing, ask the user.

### Standard workflow for any DB-touching change

1. Write the migration + paired verify SQL.
2. Confirm preview matches prod (same tables / security rules / columns, via both connectors); if not, bring preview level first.
3. Apply the migration to the rehearsal preview project.
4. Run the verify SQL and report the output.
5. If verify passes: hand off to the user with clear "apply to prod" instructions.
6. If verify fails: diagnose, fix the migration, repeat from step 2.

### Standard workflow for any frontend / API change

1. Push the branch; let Vercel build a preview deployment.
2. Check deploy status via Vercel MCP. Read build logs if it failed and attempt a fix before pinging the user.
3. If verifying behavior or an error was reported, pull runtime logs from the preview deployment.
4. Report MCP findings (preview URL, deploy status, any log excerpts) in the PR description before declaring the work done.

If either MCP errors or appears unreachable, **ask the user** — don't silently fall back to the manual workflow. The MCP being unavailable is itself useful information.

## Test conventions

- Tests live next to what they test: `src/lib/foo.js` → `src/lib/__tests__/foo.test.js`; `src/pages/Foo.jsx` → `src/pages/__tests__/Foo.test.jsx`.
- Use Vitest + React Testing Library + `@testing-library/user-event`.
- Mock Supabase using the existing patterns (see `src/lib/__tests__/recommendations.test.js` for the canonical example).
- `react-modal-sheet` is mocked globally in `src/setupTests.js` — `Sheet` is exported as a NAMED export (`{ Sheet }`), not default.
- Don't introduce new test frameworks or assertion libraries.

## Common gotchas (real ones we've hit)

- **`react-modal-sheet` import shape.** Use `import { Sheet } from 'react-modal-sheet'`, not `import Sheet from 'react-modal-sheet'`. The default-import form may work in dev but breaks in production builds and tests.
- **Timezone-naive dates.** `new Date().toISOString().split('T')[0]` writes UTC, even when the user's local time is the previous day (audit U8). Use the centralized `formatLocalDate()` helper in `src/lib/dateUtils.js` (shipped via PRD-002 P0.11) for any `eaten_on` / `scheduled_date` write. Don't reintroduce raw `toISOString().split('T')[0]`.
- **`pg_trgm` `RETURNS TABLE` ambiguity.** Naming OUT params `id`, `name`, `image_url` collides with `vault.id`/`vault.name` inside a `LANGUAGE sql` function body. Postgres flags this in some contexts (notably fresh DBs / Supabase Preview Branches). Fix: use prefixed OUT names (`match_id`, `match_name`, `match_image_url`) and qualify the SELECT (`vault.id AS match_id, ...`). See `vault_fuzzy_match` in the Phase 1 migration.
- **The Claude.ai project's master prompt may be stale.** It may list older versions of the stack (React 18, Vite 6, Vanilla CSS, Phosphor Icons). The truth is in `package.json`. If there's a conflict, **trust the codebase**.
- **`lint:ds-allow` markers.** The `lint:ds` npm script is a grep-based design-system guardrail that occasionally produces false positives on decorative icons or intentional aesthetic reverts. To silence a specific hit, add an inline comment containing `lint:ds-allow: <reason>` on the same line. Inside JSX, use `{/* lint:ds-allow: ... */}` between elements; inside a template-literal expression, use `/* lint:ds-allow: ... */`. **`App.jsx`'s bottom-nav uses `text-gray-400` for inactive labels intentionally** — see commit `54d0e66 revert(design): restore nav to lighter gray-400/brand-500 colors`. This is a known revert from PRD-005's stricter contrast rule. Don't "fix" it without an explicit decision to undo that revert.
- **Don't fix unrelated lint or test errors** while doing focused work. Note them in the PR description as follow-ups; don't expand scope unless the prompt explicitly asks.

## Visualization

Lean on visuals to keep ideas legible — this project is built by a user researcher learning to build with GenAI, so a well-placed picture often beats a paragraph. **Trigger at key moments, not every step:** default to a visual at decision points (show competing approaches side by side rather than describing them in prose), at milestones (when a screen, feature, or analysis reaches a reviewable state), and when explaining something structural or an unfamiliar technical concept. Skip visuals for routine small steps — a one-line fix, a lookup, a yes/no answer; when unsure whether a moment qualifies, offer one in a sentence rather than forcing it.

**Three default methods:** (1) **UI mockups & wireframes** — before building a screen or component (Vault, Forage, Prep Table surfaces), render an HTML mockup to eyeball and react to, rather than describing the layout; (2) **data & results charts** — turn metrics, research data, and test results into charts rendered inline for review, rather than tables of numbers; (3) **concept sketches & analogies** — for unfamiliar mechanics, a simple diagram or visual analogy, since the developer is actively learning the technical side. Flow/architecture diagrams (Mermaid) are welcome when a flow is genuinely complex, but they are optional, not a default. **Always pair a visual with a one-line plain-language explanation** of what it shows and why.

## When in doubt

1. Read `docs/NORTH-STAR.md`, then `docs/STATUS.md` (what shipped), then the top of `docs/SESSION-LOG.md` and `TASKS.md` (what's next)
2. Read the PRD for the feature you're working on (`docs/prds/`)
3. Read the prompt for your phase (`docs/prompts/`) if one exists
4. Read `docs/schema.md` and `docs/architecture.md` for system context
5. Run `git log --oneline -20` to see recent activity for context on what just shipped
6. **Ask the user before guessing.** A short clarifying question is always better than a wrong assumption.

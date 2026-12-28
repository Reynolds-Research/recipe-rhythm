# Recipe Rhythm — Session log

Newest on top. One entry per working session, written at the end of it, so the next session can
start clean: **Done** (with PR numbers) · **Verified** (what was checked, how) · **Open / owed** ·
**Next** (the one `TASKS.md` item to pick up). Keep entries short; detail lives in PRs and STATUS.

---

## 2026-12-28 — Forgot password

**Done:** PRD-010 2.7. "Forgot password?" on sign-in emails a code, then asks for a new password (`ForgotPassword.jsx`, `NewPassword.jsx`, `src/lib/passwordReset.js`; the sign-in pages now share `AuthParts.jsx`). The privacy policy names Resend. No migration. Branch `claude/project-thread-bmyzqv`.

**Verified:** unit tests, lint and build; Playwright with the real Supabase client against a fake server (code, wrong code, app restarted midway, link). **Not** verified: a real email, which needs the setup below.

**Owed:** Matt does `docs/password-reset-email.md` (Resend + Supabase), then a reset with an account outside the Supabase team, once in the iPhone app.

**Next:** "Bowl icon in the iPhone app", so the friends' build has it.

---

## 2026-12-28 — Ready for friends: delete my account, the AI question, privacy policy

**Done:** PRD-010 2.2–2.4. Settings can delete an account (`rr_delete_account`, migration `20261229000001`; `/api/delete-account`): alone, everything goes; shared, the kitchen stays with the other person (Matt's call). The app asks once before anything is sent to Anthropic, with a switch in Settings. `/privacy` is linked from sign-in and Settings. Branch `claude/project-thread-kwfl1h`.

**Verified:** migration rehearsed on preview (verify 4/4, 16 behavior checks, undo with an identical fingerprint, applied again); unit and Playwright tests, lint and build; every new screen looked at in a phone-sized browser with made-up data.

**Owed:** Matt runs the migration on prod **before** merging, sets `VITE_CONTACT_EMAIL` in Vercel, then the App Store Connect steps in `docs/ios-testflight.md`. There is no "forgot password" yet; friends will need one.

**Next:** "Bowl icon in the iPhone app", so the friends' build has it.

---

## 2026-12-28 — Two looks: "For My Wife" and "Recipe Rhythm"

**Done:** the app's name, logo and letter now follow a look saved on the household (`households.look`, migration `20261228000001`; `src/lib/looks.js`, `useLook()`). Matt and Sara's household keeps today's look; everyone else gets Recipe Rhythm with the new bowl logo, same orange, no letter. A device remembers its look for the sign-in page. Branch `claude/project-thread-pxuuo5`.

**Verified:** migration rehearsed on preview (apply, verify 4/4, behavior checks, undo with an identical fingerprint, apply twice); unit and Playwright tests, lint and build; both looks looked at in a phone-sized browser with made-up data.

**Owed:** Matt runs the migration on prod **before** merging, then a check on Sara's phone. The iPhone app's own icon is still the heart (its own item in `TASKS.md`).

**Next:** unchanged (see `TASKS.md`).

---

## 2026-12-26 — Nights off: "Eating out" and "Leftovers"

**Done:** "+ add" on a day offers two one-tap nights off. They show as a quiet card with no cooked circle, stay out of "Didn't get to these" and out of the grocery sheet's dinner count. One name rule (`isNightOff`) decides it everywhere; no migration. Branch `claude/project-thread-mxe4dl`.

**Verified:** lint, unit tests and build pass; the 15 Playwright tests pass; looked at it in a phone-sized browser with made-up data.

**Owed:** Sara's try on her phone.

**Next:** unchanged (see `TASKS.md`).

---

## 2026-12-23 — iPhone packages moved to Capacitor 8.7.2 together

**Done:** `@capacitor/core`, `cli` and `ios` 8.5.3 → 8.7.2, plus the matching version in `ios/` (from `npm run ios:sync`). This brings `tar` 8.1.12, the security fix Dependabot's PR #270 wanted; #270 moved only `cli`, which would have left the three on different versions. Removed a duplicated `ignore:` block from `.github/dependabot.yml` (added by mistake in #267; harmless). Branch `claude/project-thread-jadw7e`.

**Verified:** lint, 1,257 unit tests and build pass, alone and with Dependabot's #271; 15 of 15 Playwright tests pass with both. The iPhone build is checked by the PR's `compile` job.

**Owed:** phones keep the old version until the next TestFlight build.

**Next:** unchanged (see `TASKS.md`).

---

## 2026-12-23 — Two tests that failed at random

**Done:** "tick cooked, move to Maybe, remove" (`PrepTable.test.jsx`) no longer fails at random. An earlier test does a real drag; after one, dnd-kit ignores every click on the page for 50 ms, so the next test's first click sometimes vanished. The drag test now waits until clicks work again. "something shared from another app…" (`App.tabs.test.jsx`) could share before the new page was listening, so the item went to the previous test's closed page; it now waits for the listener. No app change. Branch `claude/project-thread-jadw7e`.

**Verified:** with that 50 ms stretched to 400 ms in the installed copy (since put back), the old test failed 3 of 3 runs and the fixed one passed 3 of 3. Sharing test: with the leftover listener cleared, 2 of 91 runs failed with "send is not a function" (nothing listening yet); with the wait, 0 of 79.

**Next:** unchanged (see `TASKS.md`).

---

## 2026-12-22 — iPhone app, phase 1 (PRD-010)

**Done:** a Capacitor 8 iPhone app around the live website; Recipe Rhythm in the iPhone Share menu, landing in Forage; Send to Whole Foods works from inside the app; a GitHub Actions workflow that builds on PRs and, by hand, sends to TestFlight. PR #265, branch `claude/project-thread-2zcvsb`. No migration.

**Verified:** Vitest 1251/1251, Playwright 15/15 (one new: the Whole Foods page), ESLint, `lint:ds`, build. All tabs checked at iPhone size with the notch and home-bar gaps simulated. The simulator build runs in CI on the PR.

**Open / owed:** Matt: Apple and GitHub setup (`docs/ios-testflight.md`), first TestFlight build, phone check 1.7. Sharing itself hasn't run on a real iPhone.

**Next:** the phone check, then phase 2 (friends), once the AI cap is on prod.

---

## 2026-12-22 — Monthly AI cap per household (ADR-006)

**Done:** each household gets $2 of AI a month, all of them together $20; Matt and Sara's household is exempt but recorded. Every AI call goes through `api/_lib/aiBudget.js`; at a limit the app says when the AI is back and the rest keeps working. Migration `20261222000001_ai_monthly_cap.sql`. Branch `claude/project-thread-push7r`.

**Verified:** preview rehearsal (verify 7/7, scenarios 20/20, undo leaves an identical fingerprint, re-applied); 60 simultaneous $0.10 calls on a local Postgres stop at exactly $2.00; Vitest 1230/1230, build, ESLint, `lint:ds`.

**Open / owed:** nothing. Merged (#264) and applied on prod 2026-12-22; on 2026-12-28 the prod verify was 7/7 and real AI calls were on the tab.

**Next:** unchanged (see `TASKS.md`).

---

## 2026-12-22 — The 7 failing Playwright tests

**Done:** the tests' fake database now has `week_ready` and `week_changes`, and the two-phone handoff tests follow today's screens: her button reads "Waiting on Matt" until he taps "I'm done picking". Branch `claude/project-thread-xw4kc0`. Tests only; no app change, no migration.

**Verified:** Playwright 14/14 (was 7/14), Vitest 1186/1186, ESLint on `e2e/`, build; independent reviewer PASS.

**Open / owed:** the fake database doesn't write change notes (a swap after "I'm done picking"); it refuses that change and logs an error saying so. Playwright ran only after a merge, not on PRs (2026-12-23: `e2e.yml` now runs it on every PR).

**Next:** Sara's phone check of Forage (criterion 2.8), then PRD-008 4b.

---

## 2026-12-22 — Forage: the tab itself (PRD-009 phase 2)

**Done:** Forage replaces Log: add a recipe from screenshots, her own words, a link or a photo of a page, check it, save it, pick a night. The app opens on the Prep Table. PR #260, branch `claude/project-thread-wcgunu`. No migration. Also closes R1.3, P1-1 and P1-3 in TASKS.

**Verified:** Vitest 1136/1136, ESLint, `lint:ds`, build, Playwright: the new add-a-recipe flow passes at phone size (AI answers faked). 7 other Playwright tests fail, the same 7 as on `main` (task added). Not yet tried with the real AI.

**Open / owed:** Matt merges #260; real inputs (an NYT screenshot, an Instagram screenshot and link, a spoken recipe) and the mic from the home-screen app; Sara adds two recipes on her phone (criterion 2.8).

**Next:** Sara's phone check, then PRD-008 4b.

---

## 2026-12-22 — Forage: design, plan and phase 1 (PRD-009)

**Done:** design and build plan for replacing Log with Forage (PRD-009); phase 1: past planned dinners count as eaten for suggestions and "Last cooked". PR #259, branch `claude/project-thread-wcgunu`. No migration.

**Verified:** Vitest 1102/1102, ESLint, `lint:ds`, build. Prod, read-only: 19 of 44 recipes will show a "Last cooked" date, up from 1.

**Open / owed:** nothing; #259 merged 2026-12-22.

**Next:** PRD-009 phase 2, the Forage tab.

---

## 2026-12-22 — Send to Whole Foods

**Done:** hand test of Amazon's ingredient page (Matt's browser: 14 of 15 lines landed in a Whole Foods cart), mockup, then built option A: `src/lib/amazonHandoff.js` (translator), `WholeFoodsBar.jsx`, pinned under the list in `GrocerySheet.jsx`. PRD-003 non-goal 5 changed for this one store, per Matt. Branch `claude/project-thread-0ono6q`.

**Verified:** Vitest, ESLint, `lint:ds`, build; new `e2e/whole-foods-handoff.spec.js` (390 px, fake Amazon) shows the bar in view and the form posted. Independent reviewer PASS; its amount findings ("500 g" sent as 500 items, "28 oz can", "2-3 lbs") then fixed with tests.

**Phone:** Matt reports Sara's try on her phone "went very well" (2026-12-22).

**Open / owed:** `e2e/handoff-two-accounts.spec.js` fails 3/3: the fake database has no `week_changes` table (since #255); not touched here.

**Next:** the two-phone week for "Who's ready"; PRD-009 phase 2.

---

## 2026-12-05 — Who's ready (partner ready indicator, design A)

**Done:** built design A (decided 2026-11-29, never started): migration `20261205000001` (`week_ready`, `week_changes`, Realtime), `src/lib/weekReady.js`, `ReadyCard.jsx`, Confirm's "Waiting on Matt" / "Confirm anyway", the change note and the after-Confirm banner wording, live reloads. PRD-008 non-goal 4 (no live sync) changed per Matt. Branch `claude/project-thread-eo3cjc`.

**Verified:** preview rehearsal (verify 11/11, write checks 24/24, rollback fingerprint identical, re-applied); Vitest 1086/1086 with CI's placeholder env (30 new); ESLint + `lint:ds` clean; build OK.

**Open / owed:** applied on prod by Matt 2026-12-05 (checked read-only: tables, rules, triggers, grants and Realtime match preview; trigger body identical); a real week on two phones (Realtime has only been tested with a fake channel).

**Next:** after the two-phone week, tick "Who's ready"; then PRD-008 4b.

---

## 2026-12-05 — Records catch-up after three weeks

**Done:** docs only. `docs/schema.md`: five migrations marked "prod pending" are live (checked on prod, read-only). `TASKS.md`: AI caches ticked (verify 8/8 on prod); the add-on item's "To tick" moved to her next add-on week; recipe-ingredients item notes #221 merged.

**Verified:** prod read-only: columns/constraint for `20261105000001`, `20261105000002`, `20261107000001`, `20261114000001`; the AI-cache verify 8/8, with 57 + 4 cached answers. Vercel log search timed out (not re-checked).

**Open / owed:** ask her about shrimp on the Nov 14 Penne; her next add-on week proves #251.

**Next:** Cookbook cleanup (test data + typo), or wait for her next add-on week.

---

## 2026-11-15 — Add-on missing from her list; sheet off the screen on iPhone

**Done:** #247 merged and `20261114000001` applied (Matt; prod verify 9/9 re-run read-only). Her first real use: "Italian sausage" on Penne saved fine, but Update list had no sausage, the note still named it, and the sheet ran off her iPhone screen. Branch `fix/grocery-addons-layout`: server-side check that every add-on is on the list (follow-up question, then a "check amount" line), the sheet's notes read the list, the add-on box is 16px on phones (iPhone zoom).

**Verified:** prod read-only (add-on row, list items, staples); Vitest 1056/1056 — the 6 new tests fail on the old code; ESLint + `lint:ds` clean; new `e2e/phone-layout.spec.js` (her week + list at 390 px) passes, but also passed before the fix: Chromium doesn't zoom like iPhone, so the zoom cause stays an inference until she tries it.

**Process note:** #247 was merged ~2 min before the migration ran (merge = deploy on Vercel). No one loaded the app in that window (edge logs).

**Next:** she pinches back out, taps Update list → sausage on the list → tick the Meal shapes item.

---

## 2026-11-14 — Meal shapes: add-ons on a planned meal; groceries for meals with no recipe

**Done:** branch `feat/meal-add-ons` (PR pending). Matt's decisions: the add-on gets its own column (not text in the name); meals with no recipe go to the grocery AI in the same change. Migration `20261114000001` (`planned_meals.add_on` + the week-changed trigger watches it) with verify + rollback + `rehearsal/08_add_on_checks.sql`. Prep Table: "+ add something" under a recipe meal (today on, recipes only), "+ shrimp" once saved, tap to change or clear; Calendar shows "Recipe + add-on". Groceries: `recipesFromMeals` returns `extras` (add-ons tied to their recipe's servings; meals with no recipe, minus nights out); `/api/grocery-list` takes `extras` (≤ 30) and may have no recipes when there are extras — one handler, so `api-server.mjs` and `api/` stay in step; the sheet's "Not on the list" line replaced by an estimates note.

**Review:** independent reviewer PASS. Fixed from its notes: the night-off rule now matches whole names only (it caught "Inside-Out Burgers"); a mouse press inside the add-on box could drag the card (now stopped; the test fails without the fix); nights off are named "Not shopped for"; one more `cleanAddOn` case. Left as known: a week confirmed before deploy names a one-off as estimated until Update list.

**Verified:** preview matched prod first (columns, rules, trigger body md5 `8f426aa7…`). Rehearsal: fingerprint before = after rollback (`7ab78a2d…` / 1178 / `ce785e7b…`), verify 9/9, write checks 16/16, re-applied twice. Vitest 1031/1031 (new: add-on helpers, page actions, extras mapping, handler + prompt with the injected client, sheet note); ESLint clean; `lint:ds` clean; build OK.

**Found:** the TASKS line "the same way one-off meals work today" was wrong — meals with no recipe added nothing to the list. The new Prep Table can't rename a meal, which answers the "does she rename?" question for today's screens.

**Open / owed (Matt):** apply `20261114000001` on prod + run its verify, then merge (order matters: the app reads `add_on`). Ask her once whether she wanted shrimp on Nov 14's Penne.

**Next:** "Usually with…" add-on suggestions (reads `planned_meals.add_on`), or the Vite advisory.

---

## 2026-11-07 (night) — 3c handoff test; Phase 2 ticked

**Done:** #237 merged (3b). This PR, `test/prd-008-handoff-e2e`: `e2e/handoff-two-accounts.spec.js` — two browser contexts on one fake database, signed in as her and Matt: she hands Tuesday over → he sees "Your night · Pick something" and keeps the ready suggestion → she sees "Matt picked this" and confirms → the grocery request holds her Monday and his Tuesday, the list is saved. Plus: Confirm before he picks ("Wait for Matt"), and taking a night back. The fake (`e2e/support/fakeSupabase.js`) now serves two accounts and the planned_meals → vault join. Ticked: Phase 2 (2a, 2b, 2b-3, 2c), 3b. STATUS updated.

**Verified:** handoff spec 3/3, lockout explorer + grocery touch with the switch on (11/11 together); full Playwright run without the switch 9 passed / 13 skipped (need the switch); Vitest unchanged.

**Then:** the missing cache table — migration `20260506000003` was never applied to prod; added rollback + one-SELECT verify, rehearsed on preview (8/8, 9/9, fingerprint equal), PR stacked on this one. For Matt: apply when back.

**Then Phase 4 planning + 4a:** Matt decided: archive the old tables (not delete); remove the old share page. 4a on `chore/prd-008-retire-old-flow` (stacked on the caches PR): old screens, the share page and the `VITE_NEW_PREP_TABLE` switch removed; Calendar/Settings old branches gone; CLAUDE.md updated. Vitest 975/975, Playwright 12/12 with no switch. 4b (archive migration) after the trip.

**Next (Matt away ~2 weeks):** Phase 4 (retire the old flow) code; Vite advisory; email out of the public repo. 3c's two-phone week when Matt is back.

---

## 2026-11-07 (late) — Phase 3 (Matt's nights): decisions, mockup, 3a data

**Done:** plan + Matt's decisions (new nights table; his nights left out of "Suggest the empty days"; a "Your name" field in Settings; mockup first). Mockup "Matt's Nights Mockup" (her week with a night handed over, his "pick something", Confirm with his night empty, Settings name). 3a on `feat/prd-008-cook-nights-data` (stacked on #235): migration `20261108000001` (`cook_nights`, `household_members.display_name`, `rr_set_my_display_name()`), verify, rollback, `rehearsal/07_cook_nights_checks.sql`. Closed by Matt: "don't round a clean pound up" (already fixed) and the brand-orange contrast item (orange stays).

**Verified (preview):** fingerprint before = after rollback (`2dac69d2…` / 1054 / `2fec0393…`), verify 13/13, write checks 19/19, re-applied.

**Open / owed (Matt):** merge #235 then this PR; apply `20261108000001` on prod + run its verify; react to the mockup (with Sara).

**Then 3b (same session):** mockup agreed (one suggestion at a time on his night). Built on `feat/prd-008-matts-nights-screens`: "Give to Matt" / "Matt's night" on each day, his "Your night · Pick something" with a ready suggestion, "Suggest the empty days" skips his nights, Confirm names his empty night ("Wait for Matt"), Settings → Your name. Vitest 1218/1218; lockout explorer + grocery touch specs 8/8 with the switch on.

**Next:** Matt applies 3a on prod, merges #235 → #236 → 3b; both set names in Settings; try a real handoff on two phones; then 3c (two-account Playwright handoff).

---

## 2026-11-07 (evening) — Two ship-first fixes: meal-log errors, recipe Remove confirm + Undo

**Done:** #234 merged (grocery amounts added up). This PR, `fix/ship-first-meal-log-and-delete`: a failed meal-log save now says so and keeps her text (Meal-log save fails silently, P0-1); Remove on a Cookbook card asks first, then offers Undo for 8 seconds (Recipe delete has no confirm and no undo, P0-2). "Label the May ingredient lists as guesses" re-scoped: no migration (the app already treats unlabelled lists as guesses); what's left is Sara's screenshots.

**Verified:** Vitest (new tests fail without the fixes); build; independent reviewer (see PR).

**Open / owed:** the brand-orange contrast item (P0-3) stays deferred by Sara's choice. Pre-existing: `ingredient_classifications_cache` table missing on prod.

**Next:** "Grocery list: don't round a clean pound up" can likely close — her Nov 8 list buys 1 lb for 1 lb (turkey, shrimp, Brussels sprouts); watch one more week. Then Phase 3 (Matt's nights).

---

## 2026-11-07 (later) — Recipes read from their links on prod; grocery amounts added up

**Done:** "Read the real recipe from a link" ticked (#233 live; migration `20261107000001` on prod). This PR, `fix/grocery-add-up-amounts`: the grocery list adds amounts the AI left as "+" (`addUpAmount`, used when saving and when showing), and the prompt asks for one total.

**Verified (prod read-only):** Matt ran Settings → Read from links (a first run stopped after 8 recipes, likely the page being left; the second finished all 17). Her 22 linked recipes: 15 from the page, 1 screenshot, 7 named for screenshots (sites that refuse). The skillet: chili powder 1 tablespoon, cumin 1½ teaspoons. After Update list, three lines still said "+" (chili powder, cumin, onion) — fixed here. Both accounts are in one household, so either can run the Settings action. Vitest 1163/1163; build green.

**Open / owed:** Sara adds screenshots for the 7 named recipes when she likes. Pre-existing: `ingredient_classifications_cache` table missing on prod (ADR-004 cache falls back, logs an error per call).

**Next:** "Label the May ingredient lists as guesses" (20 of her 37 lists are still guesses), or "Grocery list: don't round a clean pound up" (XS).

---

## 2026-11-07 — Read the real recipe from its link

**Done:** branch `feat/recipe-from-link` (PR pending; stacked on #231, which is on #230). Vercel fetch test first (temporary preview function, branch deleted): 16 of her 23 links readable from Vercel, 7 refused, same as from the PC. Built: the server opens a recipe's link and the AI copies the list from the page (Recipe block, else the page text around the ingredient lines); saved as `'page'` (migration `20261107000001`: the allowed-values rule only). Cookbook card: a new or changed link is read at once; "Read amounts from the link" on a guessed list. Settings: "Read N recipes from their links".

**Verified:** see the PR (Vitest, preview rehearsal: verify, write checks, rollback fingerprint identical, re-applied; a real AI run on the skillet's page).

**Open / owed (Matt):** apply `20261107000001` on prod (before the deploy; previews use the prod database too), then merge #230 → #231 → this PR; Settings → Read from links on prod; she checks the skillet's list (chili powder 1 tbsp).

**Next:** tick "Read the real recipe from a link" after the prod run; "Label the May ingredient lists as guesses" shrinks to what the links couldn't fix.

---

## 2026-11-06 (evening) — Her first real week on the new Prep Table; guessed amounts

**Done:** #229 merged and live (production `77ce6f1`, switch on; checked in the live app's code). Prod copy run by Matt: 06a 1 row, 06b 21 + 9, 06c 9/9 (re-checked read-only), second copy zeros. #230 (TASKS: guessed amounts; links never opened). This PR, `feat/grocery-guessed-amounts`: the grocery sheet names recipes whose amounts are guesses and always offers "Update list".
- Her report: chili powder / cumin lower than the recipe. Cause (prod read-only): One Pan Turkey Sweet Potato Skillet's list is `estimated` (AI from the name); the recipe link is saved but never opened (`analyze-recipe` gets it as text). Also found: after fixing a recipe there was no way to remake the list unless the week changed — hence the always-there "Update list".

**Verified:** see the PR.

**Open / owed (Matt):** merge #230, then this PR; she adds a screenshot to the skillet and taps Update list. Tick 2c / phase 2 after her phone check (she used it today: positive).

**Next:** **Read the real recipe from a link** with the page-text fallback (moved up); then **Label the May ingredient lists as guesses**.

---

## 2026-11-06 (later) — PRD-008 2c, Switch-over: built, rehearsed, waiting on the prod run

**Done:** #228 (ticked "Reconnect Vercel to GitHub": #227's merge built production from Git in 3 s, no manual step). This PR, branch `feat/prd-008-switch-over`, everything behind `VITE_NEW_PREP_TABLE`:
- Calendar tab reads `planned_meals` + `week_confirmations`; one "Confirmed week" shade.
- Preferences' rule check: uncooked meals from today on (not Maybes, not past); Remove deletes those `planned_meals`.
- Grocery sheet: "Added by you" (add, ✕ remove); Update list copies her lines to the new list before linking it. Matt dropped sharing and tick-offs (she orders online from Whole Foods). Mockup "Grocery Share + Own Items Mockup".
- Copy: `supabase/rehearsal/06a–06c`. Skips old plans overlapping a week confirmed on the new screens (prod: only Nov 1–5, 5 meals), dated meals only.
- Lockout explorer on the new screens: `e2e/lockout-explorer-new.spec.js`, 4/4; the fake database gained the new tables + the "changed" trigger.

**Verified:** see the PR (Vitest, eslint, lint:ds, build with the switch on, e2e both ways, preview rehearsal 9/9 + negative control, prod 06a read-only = 1 row).

**Open / owed (Matt):** the hand-off in the PR, in order: 06a → 06b → 06c on prod; tick Production on `VITE_NEW_PREP_TABLE`; merge; run the copy again (zeros); she tries it on her phone.

**Next:** tick 2c (and phase 2) after the prod run; then "Grocery list: don't round a clean pound up" (XS).

---

## 2026-11-06 — Grocery list shipped; Vercel reconnected; Linux-only deploys

**Done:** #226 merged. Matt reconnected Vercel to `Reynolds-Research/recipe-rhythm` (it was linked to `reynolds-household-world`) and set `VITE_NEW_PREP_TABLE=true` for Preview only. A push from the PC (`preview/grocery-test`, empty commit) built a preview automatically in ~15 s; shared it with a 23-hour share link. She went through the whole flow on her phone → **ticked "Grocery list: shop amounts + Assumed you have"**. This PR: TASKS, STATUS, this row, and `e2e/grocery-sheet-touch.spec.js`.
- Her report "Assumed you have doesn't expand / poor touch" didn't reproduce: real touch events (CDP) at phone size open it with 0–10 px of finger movement once the sheet has finished sliding up (a tap mid-slide lands elsewhere). Matt then tried it on his phone: fine. Not the Vercel toolbar (inference; not tested).

**Verified:** prod (read-only) Nov 1–7 list after her run: 37 items, all with a recipe amount, 0 decimals, 11 assumed, salmon 1½ lb, one onion line. Found: turkey / shrimp "1¼ lb" for 1 lb recipes → new XS item.

**Open / owed (Matt):** merge this PR (its merge is the first test of production auto-deploy — check that Vercel deploys it); delete `preview/grocery-test`; optional: remove the key from the PC's `.env`.

**Next:** PRD-008 2c, Switch-over (fresh session).

---

## 2026-11-05 (late night) — Grocery list: real AI check; never scale down

**Done:** PR (open), branch `fix/grocery-no-scale-down`. #224 and #225 merged; `20261105000002` is on prod (checked read-only).
- First real AI run (Haiku, her Nov 1–7 recipes, household 3, staples olive oil / garlic / rice; key put in the PC's `.env` by Matt). Store units and "Assumed you have" picks good; wrong: salmon "3 lb" for 3 fillets, "¾ whole", "3/16 cup", yellow + small onion as two lines, and every recipe scaled ×¾.
- **Matt decided: never scale down** (they cook whole recipes and eat leftovers; PRD-006 P0.7 amended). `scaleFactor()` = `max(1, household ÷ servings)`, worked out in code and stated per recipe in the prompt (the model no longer does the division).
- Prompt: count pieces of meat/fish as ~6 oz each; no "whole"; under ¼ cup in tbsp/tsp; size / fresh / prep words never make a different item.
- `groceryAmounts.js`: "Recipes use …" only when the recipe total is a real amount and differs by number or unit ("1" = "1 lemon"; "chopped" / "to taste" → no line).

**Verified:** re-run after the fixes (one call each, ~15–17 s): turkey, shrimp, Brussels sprouts 1 lb; salmon 1½ lb; one "onion" line, red onion apart; no "whole" or sixteenths. Vitest 1064/1064, eslint, `lint:ds`.

**Open / owed (Matt):** merge this PR; then on a preview she taps Update list on Nov 1–7. Optional: remove the key from the PC's `.env` when done testing.

**Next:** tick "Grocery list: shop amounts" after her preview test; then 2c, Switch-over.

---

## 2026-11-05 (night) — Grocery list: shop amounts + "Assumed you have"

**Done:** PR (open), branch `feat/grocery-shop-amounts` (includes the link-test docs commits). Mockup "Grocery Shop Amounts Mockup" agreed. Matt's concern: a weekly "Check you have" would re-ask spices that last months. Her answer: she checks the cupboard right before making the list when home, otherwise guesses. Decided: **"Assumed you have"**, stated not asked; Add / Always have, both with Undo; Always have writes the existing pantry list.
- Migration `20261105000002`: `grocery_list_items.recipe_quantity` + `assumed`. `quantity` now means what to buy. Rehearsed on preview: preview = prod for the table; applied twice; verify 4/4; rollback fingerprint identical (`9d3ad52e…` / 1052 / `7fc5dd4a…`); re-applied. **Not on prod yet.**
- `groceryList.js` prompt: two amounts, store units, fractions not decimals, the assumed rule; parse keeps only a real `true`. `src/lib/groceryAmounts.js`: fractions, "same amount?", pantry match, list split.
- `weekGroceries.js`: saves/loads the new columns; `setAssumed`, `setAlwaysHave`. `GrocerySheet.jsx` + `usePrepTable` wiring; subtitle "Nov 1 – 7 · 5 dinners".

**Verified:** Vitest 1056/1056 before the docs, eslint, `lint:ds`, build. Seven deliberate breaks each failed a test. **Not verified:** a real AI call (the PC's `.env` key is the old revoked one, 401), so how good the store units are is unknown until her preview test. Not changed: the old Groceries tab and the share page show the buy amount as before, with assumed items as plain lines (they move to confirmed weeks at 2c).

**Open / owed (Matt):** (1) apply `20261105000002` to prod and run its verify, before any deploy; (2) merge #224, then this PR; (3) on a preview, she re-makes the Nov 1–7 list (Update list) and checks the amounts. Optional: a working key in the PC's `.env` so I can check AI output before her.

**Next:** tick this item after her preview test; then 2c, Switch-over.

---

## 2026-11-05 (evening) — Link-reading test; grocery shop-amounts mockup

**Done:** branch `docs/link-read-test` (this PR, docs only).
- **Link test** (TASKS "Read the real recipe from a link"): prod read-only, her household has 23 linked recipes, only 1 NYT. The other 22 fetched once each from the Mac (Safari user agent), checked for a schema.org Recipe block: 9 have one (8 clean, with amounts + `recipeYield`; 1 run together in one string); 7 blocked (403: gimmesomeoven, ambitiouskitchen); 6 load with no block (broccyourbody, smittenkitchen, enjoybrami = bot check). Recommendation: **keep**, as P2 after shop amounts; the item is rewritten with a Done-when that includes trying it from Vercel.
- **Mockup** "Grocery Shop Amounts Mockup" (Design canvas, 3 screens) from her real Nov 1–7 list: today / proposed shop amounts / Check you have opened.

**Verified:** counts come from the script output (one fetch per page). Not verified: fetching from Vercel's servers (likely blocked more often; inference); whether the 6 block-less pages have the recipe as plain text.

**Open / owed (Matt):** merge this PR; react to the mockup (placement of Check you have: top vs bottom; which items count as "check you have"; whether "Recipes use" should show on every line).

**Next:** build Grocery list: shop amounts + "Check you have" once the mockup is agreed.

## 2026-11-05 (later still) — Recipe source: link and screenshots side by side

**Done:** on PR #222 (branch `fix/recipe-card-one-list`). Matt's phone feedback: the screenshot button was too loud; a recipe's link could only be added through Edit. Mockup "Recipe Source Mockup" (5 screens) agreed after one round (app style, small text actions, quiet panel, short copy).
- `src/pages/Vault/RecipeSource.jsx`, used on a Cookbook card (above the ingredient chips) and in Add a recipe (under the name): "Add link" and "Add screenshots" side by side as small text actions. A link is added or changed right on the card (no Edit): `useVault.setRecipeLink`; `https://` added if missing; empty = removed. Screenshots: "Amounts from your screenshots · Serves N · Replace". Right after a read, a quiet cream "Here's what I read" box with "Looks right". Status: "Amounts estimated · Serves N" / "No amounts saved yet." / "No ingredients yet."
- The card's old link line at the bottom is gone (it's in Recipe source). Add a recipe: the photo moved down to "Add a photo of the dish (optional)".

**Verified:** Vitest 1025/1025, eslint, build. Real Chromium at phone width (fake Supabase + stubbed AI): add link on the card → saved; screenshots → panel → Looks right; saved row = link + `screenshot` + servings 4; no page errors.

**Next:** unchanged — her screenshot test on the preview, then Grocery list: shop amounts + "Check you have".

---

## 2026-11-05 (later) — Recipe card: one ingredient list; no doubled units

**Done:** PR (open), branch `fix/recipe-card-one-list`. Matt's feedback after testing #221 on his phone: two ingredient lists on one card is redundant; "8 ounces ounces". Matt decided: the card keeps the essential / optional chips as its one list; the amounts are saved (grocery list) but shown only right after a screenshot read, in a dashed "Here's what I read" panel with "Looks right", which closes it. Below the chips: "Amounts from your screenshots · Serves 4" (or "estimated", or "No ingredients yet").
- Doubled units: the AI writes the unit in the quantity AND the unit field. `formatAmount` (groceryRecipes.js) adds the unit only when the quantity doesn't already end with it — fixes the card and the grocery-list prompt, including recipes already saved.

**Verified:** Vitest 1020/1020, eslint, build. Real Chromium at phone width with the fake Supabase + a stubbed AI read: before → panel (no "ounces ounces") → "Looks right" → one list; no page errors.

**Next:** unchanged — her screenshot test on the preview, then Grocery list: shop amounts + "Check you have".

---

## 2026-11-05 — Recipe ingredients: save them, read screenshots, fill the gaps

**Why:** her first confirmed week (preview, real data). Amounts like "1.125 lbs shrimp"; linked recipes didn't feed their real ingredients; Penne alla Vodka added nothing. Found (prod, read-only): all 4 linked recipes that week had no saved amounts or servings (added Oct 31 – Nov 3); new recipes never saved the list `analyze-recipe` returns (only the 2026-05 backfill had); 9 of 36 recipes affected; `analyze-recipe` can't open links (URL is just text); the Cookbook photo was never sent to the AI. The odd decimals = AI-estimated amounts × household 3 ÷ assumed yield 4.

**Done:** PR (open), branch `feat/recipe-ingredients`. Matt decided: separate screenshot button (up to 3, not the photo); fill the 9 now as marked estimates, replaceable by screenshots; save stays instant, list fills in the background.
- Migration `20261105000001_vault_ingredients_source` (`'screenshot'` / `'estimated'`), verify + rollback. Rehearsed on preview: preview = prod fingerprints, applied twice, verify 4/4, write checks 3/3, rollback fingerprint identical, re-applied. **Not on prod yet.**
- `analyze-recipe`: up to 3 images, "copy exactly" rule; 400 on more / wrong type / empty.
- `src/lib/recipeIngredients.js`; Cookbook form button; recipe card list + source + replace-by-screenshot; Settings "Fill in N recipes" (only recipes with no list; replaced the old re-extract-everything button); suggestions + LogMode save the estimate; a tag edit never re-estimates a screenshot list; an estimate is guarded in the database too.
- Confirm the week names recipes that added nothing or whose part is a guess.

**Verified:** Vitest 1014/1015 (the 1 = RecipeCard "Last cooked" DST test, fails on `main` too); eslint, build, `lint:ds`. Nine deliberate breaks each failed a test. Real Chromium: a 1290×2796 screenshot → 738×1600 JPEG, 142 KB (3 fit far under Vercel's 4.5 MB). **Not verified:** a real AI read of a screenshot — the Mac's `.env` still has the old, revoked Anthropic key (401). Reviewer (fresh context): **PASS**; flags 1–4 fixed (deploy-order note, estimate guarded in the DB, Save waits for screenshots, servings > 0 + `estimateFields` test).

**Open / owed (Matt):** (1) apply `20261105000001` to prod and run its verify — before anything ships, or the Cookbook won't load; (2) merge the PR; (3) on a preview: Settings → "Fill in 9 recipes", then she adds screenshots to one real NYT recipe and re-confirms the week; (4) optional: put the new Anthropic key in the Mac's `.env` (local AI calls fail today). Then tick the item.

**Next:** Grocery list: shop amounts + "Check you have".

---

## 2026-11-05 — Vault: rename a recipe

**Done:** PR (open), branch `claude/wonderful-lovelace-ti0378`. Ad-hoc request (not a TASKS item): recipe names are now editable in the Vault edit panel (text box at the top of "Edit"). Trimmed; blank disables Save; renaming to a name another active recipe uses shows "already in your vault" and keeps the editor open (case-only changes allowed). No AI spell-check on rename (a hand edit is deliberate). No migration: plans snapshot the name, so past plans keep the old name by design.
**Verified:** 3 new tests in `src/pages/__tests__/Vault.test.jsx`; full Vitest 930/930 pass; `npm run build` ok; `lint:ds` clean. 4 test files can't load locally without Supabase env vars (`supabaseUrl is required`), the same on `main`.
**Open / owed:** check on a phone after the preview deploys.
**Next:** unchanged; pick up the top of `TASKS.md`.

---

## 2026-11-04 (later) — PRD-008 2b-3: Confirm the week + groceries

**Done:** PR (open), branch `feat/prd-008-confirm-week`. Ticked 2b-2 (#216 + #218 merged, both used it on phones).
- "Confirm the week" (bottom of the week): stamps a `week_confirmations` row for Sun–Sat, then makes the week's grocery list from exactly its meals through the existing `/api/grocery-list`, and opens it in a sheet. Empty days from today on are told ("Wed Nov 4 has no meal yet. The grocery list will skip it." → Confirm anyway / Not yet), never blocking. Meals not in the Cookbook are left off and named under the list.
- Confirmed week: "✓ Confirmed <day>" + Grocery list button. After an edit (the 2a trigger stamps `changed_at`): banner at the top, **Update list** or **Keep as is** (Matt's choice, both). If the list can't be made, the week stays confirmed and offers "Make the grocery list".
- Remaking never edits the old list: new list → link → clear the stamp only if it's still the one we saw (a partner's edit meanwhile keeps the prompt) → delete the old list.
- `src/lib/weekGroceries.js`; `src/lib/groceryRecipes.js` (recipe-building moved out of `GroceryListBody`, unchanged); `WeekConfirm.jsx`, `GrocerySheet.jsx`. No migration (2a tables are on prod; checked read-only: 0 confirmations, 4 rules).
- Matt decided: the list shows in a read-only sheet on the Prep Table; share + add-your-own stay on the Groceries tab until 2c.

**Verified:** Vitest 973/973 (34 new), eslint, build, `lint:ds`. Nine deliberate breaks: eight each failed the right test; the ninth ("stamp twice") is unreachable (Confirm only shows on an unconfirmed week). Real Chromium at phone width with the stateful fake Supabase + a stubbed AI: confirm → empty-day prompt → Confirm anyway → list sheet; changed banner → Update list → new list linked, old one deleted, stamp cleared; no page errors. Reviewer (fresh context): **PASS**; its flags 1, 2 and 4 fixed (stale sheet after changing weeks, a linked list reported as failed, an unchecked link), each with a test. Not fixed (harmless): two partners remaking at once leaves a spare unlinked list; the "No ingredients saved for…" note stays until the next confirm / week change.

**Open / owed (Matt):** merge the PR; then she confirms one real week on a preview deploy (same `git archive` + `vercel deploy --build-env VITE_NEW_PREP_TABLE=true` steps as 2b-2). That writes a real confirmation + list on prod and makes one AI call. Then tick 2b-3.

**Next:** 2c, Switch-over (fresh session).

---

## 2026-11-04 — PRD-008 2b-2 follow-up: drag-and-drop + brand orange

**Done:** PR (open), branch `feat/prd-008-week-drag`. Her feedback after trying the new Prep Table: she liked it; wants to **drag meals between days** (part of how she plans) and **brand colours** (the cooked tick was green).
- `src/pages/PrepTable/dragDrop.js`: sensors copied from the old screen (mouse 8px, touch 250ms hold, plus keyboard from the grip), `resolveDrop`, a collision rule that also works for keyboard drags. Each day row is a drop target (lights up); each meal card is draggable (grip shown). A drop moves only that meal, to the end of the day; it shows at once, then saves; a failed save puts it back and says so.
- Cooked tick: `bg-brand-600` (the old screen's `#D74520`), no green left in `src/pages/PrepTable/`.
- **Swap (Matt, same day):** only the dragged meal moves; a taken spot swaps. Meal cards are drop targets too; a one-meal day swaps with its meal; 2+ meals and not on a card = join the end. The day's header shows "⇄ Swap with …" (the dragged card hides the target card). A swap is two saves; if the second fails the first is undone and the screen goes back.

**Verified:** Vitest 910/910 (18 new). Two real bugs caught and fixed: a failed drop's reload cleared the error message (a test); offline, a failed save + failed reload left the meal on the wrong day (reviewer) — now the week from before the drop is put straight back. Four deliberate breaks (offline revert, PointerSensor swap, keyboard drag on the whole card, no busy guard) each failed exactly the right test. Screen-reader announcements use meal + day names; eslint, build, `lint:ds`. Real Chromium with fake data: mouse drag Mon → Wed lit the target and saved; touch quick swipe moved nothing, press-and-hold + drag Tue → Thu saved; no errors.

- **Cooked tick on a move (Matt):** moved to a future day or a plain move → tick comes off; swapped with another cooked meal (today / past) → both keep it; never gained by moving; same-day reorder keeps it. Same rule for the "Which day?" button. `keepsCookedTick` in `plannedMeals.js`; `moveMeal` takes `cooked` / `cookedAt` so a failed swap's undo restores the tick exactly.

Extra bug found in the real-browser check and fixed: a mouse/touch drag let go outside every day could still drop on whatever the card overlapped (that fallback is now keyboard-only). Vitest 939/939 after the swap + tick work; ten deliberate breaks of the swap logic each failed a test. Reviewer round 3 FAIL: if half a swap saved and the undo also failed, the screen showed the old plan — now it reloads what is really saved, or says to refresh.

- **After both tried it on their phones ("looks and works great"):** Matt asked for subtler drag feedback — the dashed outlines are gone; the day being dragged over gets a soft tint (brand-50), a meal card about to be swapped a slightly stronger one (brand-100); the "⇄ Swap with …" text and the solid outline on the card being carried stay.

**Open / owed:** Matt merges #218; then tick 2b-2 (both have used the drag version on their phones).

**Next:** 2b-3, Confirm the week + groceries (fresh session).

---

## 2026-11-03 — PRD-008 2b-2: week screen behind the switch

**Done:** PR (open), branch `feat/prd-008-week-screen`. Also: 2b-1 rehearsed on preview through the new preview connector (records in PR #214).
- `src/pages/PrepTable/`: week tab (← / →, day buttons, day rows with + add / ✨ suggest, "Didn't get to these" tray) and Maybe tab. `usePrepTable` writes one row per action and reloads. Suggestions live only in memory until ✓ (D3).
- `src/lib/weekSuggest.js` (cookbook-only proposals via the existing recommender) and `src/lib/featureFlags.js` (`VITE_NEW_PREP_TABLE`). `App.jsx` picks the screen; unset = today's app.
- Matt decided: a recipe on the Maybe list still shows in "Didn't get to these".

**Verified:** Vitest 889/889 (37 new: 25 screen, 2 app switch, 2 flag, 6 suggest; no existing test changed), eslint, build, `lint:ds`. Reviewer FAIL on a real race (a slow reload after a save could paint the old week under the new title and save wrong days): fixed (numbered loads, the screen only draws the week matching its title, ← / → wait during saves) plus 44px targets, a visible locked-day message, failed ✓ keeps the suggestion. Seven deliberate breaks each failed a test. Screens rendered with fake data in Chromium at phone width.

**Incident (fixed in code, owed by Matt):** the first preview build put every `VITE_` setting into its public JS, including the unused `VITE_ANTHROPIC_API_KEY`, because `isNewPrepTableEnabled` defaulted to the whole `import.meta.env` object. The preview sat behind Vercel's login wall; production was clean. Fix: read only `import.meta.env.VITE_NEW_PREP_TABLE`, plus a new guard test (`src/__tests__/no-whole-env-in-client.test.js`) that fails on whole-object use; a build with planted fake secrets shows none in `dist/`. Matt did all three on 2026-11-03: leaky preview deleted, `VITE_ANTHROPIC_API_KEY` removed, new `ANTHROPIC_API_KEY` (Production + Preview), production redeployed from `main` (`px4ag78v2`; scanned: no `sk-ant`, no `VITE_` names). Still to confirm: the old key deleted in the Anthropic console, and one signed-in AI call (grocery list / recipe parse) works on production.

**Open / owed:**
- Preview deploys use the production database. Matt chose (2026-11-03) to try the new screen on real data through this PR's preview only; deployed by hand with `vercel deploy --build-env VITE_NEW_PREP_TABLE=true` (auto-deploy is broken, and Vercel blocks commits authored by Claude, so the deploy is from a copy without git history).
- Follow-ups noticed, not fixed: a stale `VITE_ANTHROPIC_API_KEY` sits in Vercel (not referenced by the code, so not in the bundle; delete it); the Vercel project shown by the CLI is `mreynolds08-glitchs-projects/recipe-rhythm`, not the team in CLAUDE.md (may explain the auto-deploy gap).

- **Try-it preview (current):** `https://recipe-rhythm-n99jg73g2-mreynolds08-glitchs-projects.vercel.app` — new screen on, real data, new key, scanned clean. Behind Vercel's login wall: open it signed in to Matt's Vercel, or ask for a ~23-hour share link. Older previews (`gmw0c9whc`, blocked `1iqub1ows`) can be deleted.
- How the preview was made (repeat for any rebuild): on the Mac, `git archive feat/prd-008-week-screen` into a temp folder, copy `.vercel/`, then `npx vercel deploy --build-env VITE_NEW_PREP_TABLE=true`; scan the bundle for `sk-ant` / `VITE_` before sharing. A plain `vercel deploy` from a checkout is blocked because the branch commits are authored by Claude.
- Open PRs for Matt to merge: #216 (this, 2b-2) and #217 (`.gitignore`: `.vercel`, `.env*`, keep `.env.example`; run `git checkout .gitignore` locally first).

**Next:** (1) she plans one real week on the preview; anything awkward gets fixed on #216 before merge; tick 2b-2. (2) Fresh session: 2b-3, Confirm the week + groceries — start from `TASKS.md` 2b-3, `src/pages/PrepTable/`, `week_confirmations` (`docs/schema.md`) and the existing `/api/grocery-list` + `src/lib/groceryList.js`.

---

## 2026-11-02 (late) — PRD-008 2b-1: week data + helpers

**Done:** PR #213, merged (`d4d3d4e`). Applied to prod 2026-11-02 by Matt (verify 15/15) — before the preview rehearsal, by mistake; harmless (additive, nothing reads it yet).
- Migration `20261102000002_week_days`: `household_preferences.usual_days` (Sun–Thu default) and `week_days` (a week's own days, only for weeks she changed), membership rules, `rr_valid_week_days()`. Verify (15 checks), rollback, `rehearsal/05_week_days_checks.sql` (15 scenarios).
- `src/lib/weekRange.js` (Sun–Sat weeks, ← / →, shown days = chosen days + any day with a meal, day-button toggle; DST-safe) and `src/lib/plannedMeals.js` (load a week, save its days, add / move / remove / cooked, Maybe list, "Didn't get to these").
- Switch for the new screens: `VITE_NEW_PREP_TABLE` build setting (Matt's choice).

**Verified:** full rehearsal kit on a local Postgres 16 (prod shape → seed → phase 1 → 2a + copy → this): applied twice, verify 15/15, write checks 15/15 (each refusal for the intended reason), rollback → fingerprint identical, 2a verify still 21/21, re-apply passes. Read-only: preview has 2a and only fake accounts; prod has 2a. Vitest 854/854, eslint clean, build green. Reviewer subagent: FAIL on one real bug (the day toggle saved meal days into the week and the usual days), fixed with tests; re-reviewed.

**Open / owed:**
- ~~Preview rehearsal~~ done 2026-11-03 through the new preview connector: fingerprint before = after rollback (`78d1e166…` / 1008 / `bbaf7ed5…`), verify 15/15, write checks 15/15, re-applied, so preview matches prod.
- Supabase connector item (TASKS): preview half met; prod is a read-only role, but a direct write test is still to do.
- Decide: should a recipe parked on the Maybe list still show in "Didn't get to these"? (Today: yes.)

**Next:** 2b-2, the week screen behind `VITE_NEW_PREP_TABLE`.

---

## 2026-11-02 — PRD-008 phase 2a: calendar data

**Done:** PR #211 (open, not merged). Phase 2 split into 2a data / 2b screens / 2c switch-over (`TASKS.md`).
- `planned_meals` (one row per meal; no date = Maybe) and `week_confirmations` (a stamp on a date range, linked to its grocery list), with the household membership rules.
- "Changed since confirmed": a trigger stamps `changed_at` when a meal in a confirmed range is added, removed, renamed, re-linked or moved; ticking cooked / reordering / assigning don't.
- `rr_copy_legacy_plans()`: admin-only, re-runnable, mirrors the old tables (Matt's choice) but never overwrites, removes or re-adds a meal touched on the new screens (`rr_legacy_copied` ledger).
- No app change.

**Verified:** preview, from a fresh rebuild: verify 21/21; rehearsal scenarios 27/27 (writes, "changed since confirmed", re-run mirroring); rollback → schema + data fingerprint identical; applying twice and copying twice are no-ops. Vitest 802/802, build green. Reviewer subagent: PASS; its flags 1, 2, 4 and 5 fixed in the second commit. Prod data checked read-only: 21 dated + 3 Maybe items and 10 served plans, none of which break the new rules.

**Open / owed:**
- Matt: review + merge the PR; optionally apply to prod now (steps in the PR). The real copy runs again at 2c either way.
- Confirm the D4 narrowing (cooked / reorder / assign don't mark a week changed), marked INFERRED in the PRD.
- Week shape for 2b: she must be able to show fewer days as well as more. Decide on a mockup.
- Known, not fixed: one meal edit stops a copied confirmation from mirroring (safe side); update rules let a member rewrite "who added it" (same as phase 1).

**Next:** 2b, the new Prep Table behind an off switch. Start with the week-grid mockup.

---

## 2026-11-01 (late) — Recipe search (P2-1, search half)

**Done:** PR #209 (open, not merged).
- `searchRecipes(recipes, query)` in `src/lib/recipeSearch.js`: every word must match name / tags / notes; accent- and case-insensitive; ranked name-prefix → all words in name → the rest. Pure, so PRD-008 phase 2's "+ add" can reuse it.
- `RecipeSearchInput` (× and Escape clear; 16px text, no iOS zoom).
- Prep Table day picker: typing swaps the three sections for "From your cookbook" plus `Add "<query>" as-is` (one-off meal, not saved). No AI call while searching.
- Cookbook: filters the list, "N of M recipes", no-match message + Clear search, starter suggestions hidden while searching.
- The Prep Table's vault query now also loads `dietary_tags, notes` so search can see them.

**Verified:** Vitest — all new tests pass; lint, `lint:ds`, build green. Reviewer subagent: PASS (table in PR). Not yet clicked through on a preview deploy.

**Open / owed:**
- Matt: try both search boxes on the preview deploy, then merge #209.
- Two `RecipeCard.test.jsx` last-cooked tests fail locally on `main` too: "N days ago" is built by subtracting 24h steps, which crosses the 2026-11-01 DST change. CI (UTC) is unaffected. Follow-up, not fixed here.

**Next:** PRD-008 phase 2 — calendar data + new Prep Table (`TASKS.md` "Phase 2"); P2-1 sort + seed collapse remain open.

---

## 2026-11-01 (evening) — PRD-008 phase 1: shared household live

**Done:** PR #208.
- **Migrations:** households + one-per-account membership; `household_id` on the 8 kitchen tables; membership security rules via a SECURITY DEFINER helper; sign-up trigger. Matt now shares his wife's household ("Our kitchen"); his 6 old recipes stay in his old, memberless household.
- **Security fix:** `current_leftovers` had been readable with the public key (it ignored the security rules).
- **App:** ~27 `user_id` filters → household (`src/lib/household.js`). Deliberate exceptions: `plan_drafts`, and LogMode's back-link of the meal just logged.
- **Rollbacks + rehearsal:** a rollback for each migration, plus a preview rehearsal kit (`supabase/rehearsal/`).

**Verified:**
- **Preview (Supabase):** schema rebuilt from prod's catalog (fingerprint identical to prod). Apply → 40/40, 37/37, 14/14 → roll back (schema + data identical to before) → apply again.
- **Prod (applied by Matt, one all-or-nothing paste):** read-only, 44/44 setup checks. Both accounts see the same 34 recipes / 7 plans / 13 items. An outsider sees 0 rows.
- **Tests:** Vitest 776/776, lint and build green. E2E green except 3 lockout-explorer scenarios that fail on `main` too; with #207's spec, 6/6. Reviewer subagent: PASS.

**Open / owed (Matt):**
- Merge #207 and #208 (#208 right away: the old app can't save preferences or tag options until it deploys).
- Then on both phones: sign out and back in, check you both see the same Cookbook and plan.
- The prod setup file with real emails is in `~/rr-sql/` (outside the repo). Delete it, plus `.env.preview`, when you no longer need them.

**Postscript (2026-11-02):** after merging, Matt's Cookbook was empty: the new app never deployed (Vercel isn't linked to GitHub; prod was still on #202, which filters by `user_id`). Matt deployed `main` by hand → live at `d65771c`, shared Cookbook confirmed by Matt. TASKS: reconnect Vercel to GitHub.

**Next:** PRD-008 phase 2 — calendar data + new Prep Table (`TASKS.md` "Phase 2").

---

## 2026-11-01 (later) — lockout found, household + calendar spec

**Done:** Mapped the Prep Table flow from the code and built a Playwright lockout explorer on a stateful fake Supabase (PR #201): four traps reproduced, all from locked "period" boxes. Wrote PRD-008 (shared household + calendar planning: meals sit on dates, nothing locks, "Confirm the week" is her final say, Matt's nights, tested rollbacks). TASKS.md: PRD-008 phases + the parked Supabase two-connector fix. STATUS: PRD-008 row.

**Verified:** Explorer 6/6 scenarios ran to completion; findings cross-checked against her production plan history (read-only). Confirmed which account is hers (read-only; emails kept out of the repo).

**Answered (her):** week = Sun–Thu with Fri/Sat on demand; fine with tapping ✓ on suggestions; yes to the stopgap — shipped as PR #205 (ended week opens straight into the suggested-week view; explorer rerun: Friday → brainstorm, next week from fresh suggestions, week 1 history intact; still locked mid-week until PRD-008).

**Open / owed (Matt):** merge PRs #200, #201, #204, #205 (order doesn't matter; #205 is independent). #199 (jest-dom 7) needs its own look.

**Next:** PRD-008 phase 1 — household schema, setup migration, membership security rules, rollback script rehearsed on preview.

---

## 2026-11-01 — plan draft syncs to the account

**Done:** Her in-progress plan now saves to her account (~1 s after each edit), so it follows her across devices; on load the newer copy wins (device or account); serving or resetting deletes the draft. A status line under "Serve This Plan" says "Draft saved to your account" or "…on this device only". New table `plan_drafts` (separate from `meal_plans` on purpose — every `meal_plans` reader assumes "served"). Ticked the stale React-mismatch blocker (fixed in `5ff8dd4`). PR: see `feat/plan-draft-sync`.

**Verified:** 762/762 Vitest (13 new data-layer tests, 5 new BrainstormMode tests), `npx eslint .` 0 errors, `lint:ds` clean, `npm run build` ok. Migration applied to **prod** by Matt via SQL Editor (meant for preview; harmless — additive, empty table); live check: 4 columns, RLS on, 4 owner policies, 0 rows. Not applied to the preview branch. Supabase MCP `apply_migration` confirmations timed out 3× (prompt never reached Matt); read-only `execute_sql` works without a prompt.

**Open / owed:** after merge, check on two devices that a draft started on one appears on the other. Still separate accounts: Matt can't see her draft until the household spec ships.

**Next:** write the household-sharing spec (shared plan, Matt's nights as slots she hands him), then the silent meal-log save failure (P0-1).

---

## 2026-11-01 — Prep Table drag easier on phones

**Done:** Requested by Matt's wife: moving meals between days wasn't discoverable and barely worked on a phone. Root cause: `PointerSensor` claimed touch presses and the browser cancelled them as a scroll, so press-and-hold never started a drag. Swapped to `MouseSensor` + `TouchSensor`; the whole meal card is now the handle (bigger, darker grip), with a buzz and lift on pickup and an outlined landing day. Served plans no longer show a grip that does nothing. PR on `feat/prep-drag-affordance`.

**Verified:** New Vitest (`MealPlanCard.test.jsx`) and a new Playwright test (`e2e/prep-table-touch-drag.spec.js`) that drives real touch events at phone size against the mocked backend; both fail without the fix. Full Vitest 747/747, all 5 e2e, build, `lint:ds`. Not tried on a real phone yet.

**Open / owed:** Moving meals after a plan is served is a bigger change (DB writes); revisit with the lockout findings. `TASKS.md` still lists "main is red" (react/react-dom mismatch), but Vitest is fully green on `origin/main` @ `9aa2276` after #197; close that item after checking.

**Next:** close the react-pair blocker if confirmed, then P0-1 (meal-log save fails silently).

---

## 2026-10-31 — North Star ratified

**Done:** Replaced the draft `docs/NORTH-STAR.md` (which was reverse-engineered from the shipped PRDs) with one built from a facilitated interview with Matt, including his wife's own priority ranking. Goal: every week she plans is fully covered, varied, and shopped for, and the app helps close the gaps, including Matt's nights. Five outcome criteria, three non-goals, a "not now" list, and drift signals for the monthly PRD-drift audit. Every line is tagged CONFIRMED or INFERRED.

**Verified:** Gap check against all seven PRDs (problem, goals and non-goals sections) and TASKS.md. Biggest gaps: Matt can't use the shared plan (single-user model; partner collaboration is a non-goal in two PRDs), no variety flag on her own picks, no grocery coverage check, no measurement hooks.

**Open / owed (Matt):** review and merge the PR; decide which suggested TASKS.md and PRD changes to adopt.

**Next:** fix main being red (the React / React DOM version mismatch). Still the blocker.

---

## 2026-10-30 (later) — audit reports local only

**Done:** `run-audits.sh` no longer posts GitHub issues (repo is public; security/RLS findings). Reports go to `.audit-logs/<audit>-<date>.md`, indexed newest-first in `.audit-logs/INDEX.md`. README, systemd unit and TASKS updated.

**Verified:** with a stub `claude`, two runs wrote both reports, stripped the outer code fence, and put the newer run first in INDEX.md; no `gh` calls remain in the script.

**Owed (Matt):** after merge, on the PC: switch to `main`, `scripts/systemd/install.sh`, enable the timer.

**Next:** P0-1.

---

## 2026-10-30 — project-system audit fixes (Cowork, Linux PC)

**Done:** this PR. Added `docs/NORTH-STAR.md` (DRAFT for Matt), the `reviewer` subagent, a "Definition of done" in `CLAUDE.md`, `CI` on every PR (Vitest + build), this log. `TASKS.md` is now the single next-work list with a Done-when per item (ROADMAP folded in). The PRD-drift audit prompt points at STATUS / NORTH-STAR / PRD-001–007 / ADR-001–005 instead of the retired `RECIPE_TODOS.md`. The audit runner runs on Linux (`scripts/systemd/`, not armed). STATUS reconciled to `18b60cb`. The two 2026-10-25 commits from `backup/pre-migration-2026-10-25` were carried onto `main` here.

**Verified:** `npm run build` passes on `main`. `npx vitest run` on `main`: 27 of 62 files fail at import (React 19.2.7 vs react-dom 19.2.6); the 529 tests that load pass. So `CI` will be red until FIX-REACT-PAIR lands — that's the gate working.

**Open / owed (Matt):** ratify or edit `docs/NORTH-STAR.md`; decide where audit findings go before arming the timer (the repo is public); switch the PC checkout from the backup branch to `main` after merge.

**Next:** FIX-REACT-PAIR, then P0-1.

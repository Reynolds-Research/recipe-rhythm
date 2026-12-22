# Forage (PRD-009) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Log tab with a screen for adding recipes, and make suggestions learn from past plans instead of the log.

**Architecture:** Phase 1 (Task 1) feeds past `planned_meals` rows into the existing recommender and "Last cooked". Phase 2 (Tasks 2–5) teaches `/api/analyze-recipe` to return a name and accept a spoken description, turns any source into one "draft" object, and adds a three-step screen (Find → Check → Saved) that saves through the existing `useVault.addRecipe`.

**Tech Stack:** React 19, Vite 8, Tailwind 4, Supabase, Anthropic SDK, Vitest + React Testing Library, Playwright. No new dependencies.

**Spec:** [docs/prds/PRD-009-forage-add-recipes.md](../prds/PRD-009-forage-add-recipes.md)

**Pull requests:** Phase 1 is one PR, Phase 2 another. Phase 1 goes first, so nothing loses history when Log is removed.

## Global Constraints

- No database migration. `vault.ingredients_source` accepts only `screenshot`, `page`, `estimated`.
- Code is named `AddRecipe` / `addRecipe`; "Forage" appears only as the tab's label in `App.jsx`. Page id: `'add'`.
- JavaScript only. Use the primitives in `src/index.css` (`btn-primary`, `card`, `chip`, `section-heading`, `input-base`). `npm run lint:ds` stays clean; tap targets are at least 44px.
- Scope every query by `household_id` through `getHouseholdId()`. Dates go through `formatLocalDate()` / `weekRange.js`.
- Server logic goes in `api/_lib/analyzeRecipeHandler.js`, which both `api-server.mjs` and `api/analyze-recipe.js` already use.
- `import { Sheet } from 'react-modal-sheet'` (named).
- PR #258 edits `PrepTable/index.jsx` and `GrocerySheet.jsx`. Don't edit either here.

## Review Focus

1. She goes to Instagram mid-recipe and iOS reloads the app: the unsaved Check is still there (Task 4).
2. She taps Save twice: one recipe is saved (Task 4).
3. The mic is unsupported or refused: typing still works and the message is shown (Task 4).
4. A second reading finishes after she pressed Back: it doesn't replace the screen (Task 4).
5. Adding to a day that already has a meal: both stay, the new one after it (Task 4).

---

## Phase 1

### Task 1: Past planned dinners count as eaten

**Files:**
- Modify: `src/lib/plannedMeals.js`, `src/lib/weekSuggest.js`, `src/pages/PrepTable/usePrepTable.js`, `src/pages/Vault/useVault.js`
- Test: `src/lib/__tests__/plannedMeals.test.js`, `src/lib/__tests__/weekSuggest.test.js`, `src/pages/PrepTable/__tests__/PrepTable.test.jsx`, `src/pages/__tests__/Vault.test.jsx`

**Interfaces — produces:**
- `loadPlannedHistory(supabase, userId, { from, before }): Promise<Array<{ vault_id, name, planned_on }>>`: rows with a recipe, `planned_on >= from` (left out: no lower limit) and `planned_on < before`, newest first.
- `lastCookedMap(logRows, plannedRows): Map<vaultId, 'YYYY-MM-DD'>`: pure; the latest date from either.
- `suggestForDays({ …existing, history = [] })`: `history` is `loadPlannedHistory` rows.

- [ ] **Step 1: Failing tests for the pure parts**

```js
// weekSuggest.test.js — Date faked to 2026-12-22 (vi.setSystemTime)
it('does not suggest a dinner planned 3 days ago, ticked or not', () => {
  const vault = [{ id: 'a', name: 'Tacos' }, { id: 'b', name: 'Soup' }]
  const history = [{ vault_id: 'a', name: 'Tacos', planned_on: '2026-12-19' }]
  const out = suggestForDays({ dates: ['2026-12-23'], vault, history })
  expect(out['2026-12-23'].id).toBe('b')
})
it('counts a dinner once when it is both logged and planned that day', () => {
  // Spy on getRecommendations: recentMeals and served items hold one 'a' between them.
})
// plannedMeals.test.js
it('lastCookedMap takes the later of the log and the plan', () => {
  const m = lastCookedMap(
    [{ vault_id: 'a', eaten_on: '2026-11-02' }],
    [{ vault_id: 'a', planned_on: '2026-12-10' }, { vault_id: 'b', planned_on: '2026-12-01' }],
  )
  expect(m.get('a')).toBe('2026-12-10')
  expect(m.get('b')).toBe('2026-12-01')
})
```

Also test `loadPlannedHistory`: it filters on `household_id`, on `vault_id` not null, with `gte` on `from` and `lt` on `before`; it omits `gte` when `from` is missing.

- [ ] **Step 2:** `npx vitest run src/lib/__tests__/weekSuggest.test.js src/lib/__tests__/plannedMeals.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the three functions. In `suggestForDays`, add `history` to the rows passed as served plan items; drop any whose `vault_id|date` is already in `recentMeals` or `weekMeals`.
- [ ] **Step 4:** Same command. Expected: PASS.
- [ ] **Step 5: Failing Prep Table test.** With today Tue 2026-12-22 and the next week open, a recipe planned Wed 2026-12-23 is not proposed by ✨. After that meal is removed and the week reloads, it can be.
- [ ] **Step 6:** In `usePrepTable.queryWeek(start)`, load `loadPlannedHistory(supabase, userId, { from: addDays(start, -90), before: start })`, with the same `.catch` → `[]` and `console.warn` as its neighbours. Keep it on `week.history` and pass it in **every** `suggestForDays` call (there are three). It belongs in `queryWeek`, not `loadKitchen`: that reloads after every change (criterion 1.3), and stopping at `start` avoids counting the open week twice.
- [ ] **Step 7: Failing Cookbook test.** An unticked dinner planned 2 days ago shows "Last cooked 2 days ago"; one planned today or later shows nothing.
- [ ] **Step 8:** In `queryRecipes`, add `loadPlannedHistory(supabase, userId, { before: formatLocalDate() })` to the `Promise.all` (non-fatal on failure) and build the map with `lastCookedMap`.
- [ ] **Step 9:** `npx vitest run`, `npm run lint`, `npm run lint:ds`, `npm run build`. Expected: all pass.
- [ ] **Step 10:** Commit `feat(suggest): past planned dinners count as eaten (PRD-009 phase 1)`. Run the `reviewer` subagent, update STATUS, TASKS and SESSION-LOG, open the PR.

---

## Phase 2

### Task 2: The reader returns a name and takes a description

**Files:**
- Modify: `api/_lib/analyzeRecipeHandler.js`, `src/lib/constants.js` (`buildAnalyzeRecipePromptBlock`), `src/lib/analyzeRecipe.js`, `src/lib/recipeIngredients.js`
- Test: `src/lib/__tests__/analyzeRecipeHandler.test.js`, `analyzeRecipe.test.js`, `recipeIngredients.test.js`

**Interfaces — produces:**
- Request body gains `description?: string`, used up to 2000 characters. Response `components.name: string | null`.
- `readIngredients({ …existing, description })`. The name is at `result.components.name`.
- `export const DESCRIPTION_RULE`, with this meaning: *the text above is the cook describing their own dish. Include every ingredient they name. Keep any amount they give exactly. Estimate only the missing amounts. Add an ingredient they didn't name only if the dish can't be made without it.*

- [ ] **Step 1: Failing handler tests**
  - With `description: 'chicken and rice, a pound of chicken thighs'`, the prompt contains that text inside `"""` quotes and contains `DESCRIPTION_RULE`.
  - A description containing `"""` can't close the quotes (same replacement as the page text).
  - A 3000-character description is cut to 2000. A non-string is ignored.
  - Without `description`, `DESCRIPTION_RULE` is absent.
  - A model answer with `"name": "Skillet Gnocchi"` returns `components.name === 'Skillet Gnocchi'`; a blank or missing name returns `null`.
- [ ] **Step 2:** `npx vitest run src/lib/__tests__/analyzeRecipeHandler.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. The prompt block gains `"name"`: the dish's title as the source gives it, repeated unchanged when a Recipe Name was given, null when unknown.
- [ ] **Step 4:** Client pass-through, tested: `analyzeRecipe({ description })` sends it, and the body is unchanged when it's absent.
- [ ] **Step 5:** `npx vitest run src/lib`. Expected: PASS. Commit `feat(api): analyze-recipe returns a name and reads a description`.

### Task 3: One draft, whatever the source

**Files:**
- Create: `src/lib/recipeDraft.js`
- Modify: `src/pages/Vault/useVault.js` (`addRecipe` result only)
- Test: `src/lib/__tests__/recipeDraft.test.js`, `src/pages/Vault/__tests__/useVault.add.test.js`

**Interfaces — produces:**
- `EMPTY_DRAFT`: every field `addRecipe` takes: `name, cuisineType, flavorProfile, notes, recipeUrl, proteins, cookingMethod, mainCarb, dietaryTags, dairyComponents, vegetables, fruits, prepTimeMinutes, ingredientsClassified, ingredients`. Strings `''`, lists `[]`, the rest `null`.
- `draftFromScreenshots(files, { base = EMPTY_DRAFT, read, prepare })`, `draftFromLink(url, { read })`, `draftFromWords(text, { read })`. Each resolves to `{ ok: true, draft, message: string | null }` or `{ ok: false, message }`. `read` defaults to `readIngredients`, `prepare` to `prepareScreenshot`.
- `saveDraft(userId, draft)`, `loadDraft(userId): draft | null`, `clearDraft(userId)`: localStorage key `rr-recipe-draft:<userId>`, dropped after a day (changed while building: iOS empties sessionStorage when it closes the app); bad JSON or blocked storage gives `null`, never throws.
- `addRecipe` resolves to `{ ok: true, id, name }`; for a duplicate, `{ ok: false, reason: 'duplicate', id, name }` with the existing recipe's id.

- [ ] **Step 1: Failing tests**

```js
it('screenshots: fills name, tags and the real list', …)  // ingredients.ingredients_source === 'screenshot'
it('screenshots with a base keep its link and name', …)   // adding screenshots after a refused link
it('screenshots: more than 3 is refused', …)              // message 'Pick up to 3 screenshots.'
it('screenshots: no list found', …)                       // ok: false, the PRD's exact message
it('link read: source is page', …)
it('link refused: keeps the link, drops the estimate', …) // page: { read: false, reason: 'blocked' }
//   → ok: true, draft.recipeUrl kept, draft.name === '', draft.ingredients === null, message from linkMessage
it('words: source is estimated and her words are in notes', …)
it('words: just a name leaves notes empty', …)            // 'tacos' → name 'Tacos', notes ''
it('words: reader down still gives a draft', …)           // read → null: ok: true, notes = text, name = '' (or the text if ≤ 60 characters)
it('a broken saved draft loads as null', …)
```

- [ ] **Step 2:** Run both test files. Expected: FAIL.
- [ ] **Step 3:** Implement. Reuse `cleanLink` and `linkMessage` from `Vault/recipeSourceHelpers.js`, and `ingredientFields`. "Just a name" means the text equals the returned name, ignoring case, spaces and end punctuation.
- [ ] **Step 4:** Run again. Expected: PASS. Commit `feat(recipes): build a recipe draft from screenshots, a link or words`.

### Task 4: The screen

**Files:**
- Create in `src/pages/AddRecipe/`: `index.jsx` (which step; the draft), `FindStep.jsx`, `WordsStep.jsx`, `CheckStep.jsx`, `SavedStep.jsx`
- Create: `src/pages/Vault/RecipeDetailsFields.jsx`: the cuisine-to-notes fields and dish photo moved out of `RecipeForm.jsx`, controlled by `value` / `onChange(patch)`
- Test: `src/pages/AddRecipe/__tests__/AddRecipe.test.jsx`

**Interfaces**
- Consumes: Tasks 2 and 3; `useVault(userId)` for `recipes, addRecipe, extrasByCategory, addExtra`; `useSpeech`; `normalizeMealName` + `MealNameConfirmSheet`; `loadWeek`, `addMeal`, `shownDates`; `DayChoiceSheet`.
- Produces: `export default function AddRecipe({ userId, onOpenRecipe })`, where `onOpenRecipe(id)` opens that recipe in the Cookbook.

Copy: headers "Found something good?", "What goes in it?", "Does this look right?", "Saved". Choices: "Screenshots", "From my head", "Paste a link", "Photograph a page". Buttons: "Next", "Save to Cookbook", "Pick a night", "Put it on the Maybe list", "Add another recipe". Guess label: "Amounts are a guess".

- [ ] **Step 1: Failing tests, one per behavior**
  - Find shows the four choices, plus the 5 newest recipes; tapping a recipe calls `onOpenRecipe(id)`.
  - Picking files → "Reading…" → Check with the name and ingredient count; Save calls `addRecipe` once even when tapped twice.
  - "From my head", typed "chicken and rice", Next → Check. With speech unsupported, the text box and Next still work and the hook's message shows.
  - A refused link → Check with the message and an "Add screenshots" button. Screenshots added there keep the link.
  - Save is disabled while the name is blank.
  - A name she edited goes through the spelling check; an untouched one doesn't.
  - A duplicate → "Tacos is already in your Cookbook", and "Plan this one" opens Saved for the existing id.
  - A failed save → an alert, still on Check, with the draft intact.
  - Unmount at Check and mount again → still at Check. After a save, mounting shows Find.
  - Back while reading → the late result is ignored.
  - Pick a night offers this week's and next week's shown days from today on. Choosing a day with one meal calls `addMeal` with that date, `vaultId` and `position: 1`. Maybe calls it with `plannedOn: null`. A failure shows an alert and lets her retry.
- [ ] **Step 2:** `npx vitest run src/pages/AddRecipe`. Expected: FAIL.
- [ ] **Step 3:** Move the fields to `RecipeDetailsFields.jsx`. `RecipeForm.test.jsx` still passes.
- [ ] **Step 4:** Build the steps to match the sketch. "Photograph a page" is a file input with `capture="environment"`; "Screenshots" has no `capture` and allows several. Ignore late results with a request counter, as `usePrepTable`'s `loadSeq` does. The dish photo isn't kept in the saved draft.
- [ ] **Step 5:** Run the tests. Expected: PASS. Commit `feat(add-recipe): find, check, save and plan a recipe`.

### Task 5: Switch the tabs and retire Log

**Files:**
- Modify: `src/App.jsx`, `src/pages/Vault/index.jsx`, `src/lib/weekSuggest.js` (comments), `CLAUDE.md`, `README.md`, `docs/architecture.md`, `e2e/vault.spec.js`, `src/pages/__tests__/Vault.test.jsx`, `src/__tests__/routing.test.jsx`, `src/__tests__/a11y.test.jsx`
- Delete: `src/pages/LogMode.jsx` and its three tests; `src/__tests__/App.recentMeals.test.jsx`; `src/pages/Vault/RecipeForm.jsx` and its test; `src/components/VaultMatchSheet.jsx`; `src/lib/vaultMatch.js` and its test
- Test: `src/__tests__/App.tabs.test.jsx`

- [ ] **Step 1: Failing tests.** The app opens on the Prep Table; tabs read Forage, Cookbook, Prep Table, Calendar in that order; no "Log" button; the Cookbook's "Add a new recipe" button shows AddRecipe; `onOpenRecipe('r1')` shows the Cookbook with `r1` expanded (`sessionStorage['vault-expanded-id']`).
- [ ] **Step 2:** Implement. `Vault` gains `onAddRecipe`, and its inline form goes. `App` loses the recent-meals query. Tab icon: `CirclePlus`.
- [ ] **Step 3:** Move any assertion in a deleted test that still applies (screenshot limits, spelling check) into Task 4's tests. Check that `rg "LogMode|RecipeForm|vaultMatch|VaultMatchSheet" src` finds nothing. The `meals` table and `vault_fuzzy_match` stay in the database.
- [ ] **Step 4:** Update `e2e/vault.spec.js`: add a recipe from words, plan it, see it in the Cookbook. Run the Playwright suite with `--trace off`.
- [ ] **Step 5:** `npx vitest run`, `npm run lint`, `npm run lint:ds`, `npm run build`. Expected: all pass.
- [ ] **Step 6:** Commit `feat(nav): Forage replaces Log; the app opens on the Prep Table (PRD-009 phase 2)`. In `TASKS.md`, close R1.3 (the "last night" bug goes away with Log) and the `LogMode` half of the public-email item. Run the `reviewer` subagent, update STATUS and SESSION-LOG, open the PR.
- [ ] **Step 7:** On the preview, with real inputs: one NYT screenshot set, one Instagram caption screenshot, one spoken recipe, one Instagram link. Record what each filled in on the PR. Then Sara's phone check (2.8).

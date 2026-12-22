# PRD-009: Forage — add recipes as you find them (replaces the Log tab)

**Status:** Draft v1.0, direction approved by Matt 2026-12-22
**North Star criteria moved:** "Never unprepared" (real ingredients reach the grocery list) and "Variety within the week" (suggestions know what was planned lately)
**Build plan:** [docs/prompts/prd-009-forage-build-plan.md](../prompts/prd-009-forage-build-plan.md)

CONFIRMED = Matt said it. INFERRED = Claude's design call, for Matt to correct.
The name "Forage" is CONFIRMED (Matt, 2026-12-22). The sketch shows an earlier tab order; section 2 has the right one.

![Sketch of the four screens](../screenshots/prd-009-forage-sketch.png)

## 1. Problem

1. **Logging after eating isn't how the app gets used.** The real flow is: find a recipe in the wild, add it to the Cookbook, plan from the Cookbook, shop. (CONFIRMED) Production, 2026-12-22: 3 log entries ever, none since early November; 13 recipes added since Oct 31.
2. **Recipes arrive without their ingredients.** 6 of those 13 have no link and no screenshots, so their grocery amounts are guesses. They come mostly from Sara's head and Instagram, sometimes a cookbook. (CONFIRMED)
3. **Suggestions barely know what was eaten.** They, and "Last cooked", read only the log. A dinner from last week can be suggested again this week. The "cooked" tick can't fill in: 0 of 13 dinners planned since Nov 22 are ticked.

## 2. What we build

### Phase 1 — History comes from the plan

- A dinner planned on a past day **counts as eaten** unless it was moved or removed. No tick needed. (CONFIRMED)
- Suggestions for a week look at every planned dinner before that week, so planning next week also avoids this week's meals. (INFERRED)
- "Last cooked" on a Cookbook card uses the same rule.
- The 3 old log entries still count. A dinner both logged and planned on one day counts once.

### Phase 2 — The Forage tab

1. **Find.** Two equal main choices, because head and Instagram are the main sources: **Screenshots** and **From my head**. Below them: **Paste a link** and **Photograph a page**. Then the last 5 recipes added; ones with guessed amounts say so and open in the Cookbook, where screenshots can be added.
2. **From my head.** Say or type the dish and what goes in it. Amounts she gives are kept; the rest are estimated and marked as a guess. Just a name works too. Her own words are saved in the recipe's notes, since they're the only record. (INFERRED)
3. **Check.** The name, ingredients, servings and tags are filled in. She can fix the name, open "Edit details" for the rest, and save. Nothing is saved before this.
4. **Saved.** Pick a night (this week or next), put it on the Maybe list, or add another.
5. **One way in.** The Cookbook's + opens this tab; the old long form goes away. (CONFIRMED)
6. **The app opens on the Prep Table.** Tab order, left to right in the order things happen: Forage, Prep Table, Cookbook, Calendar. (CONFIRMED, Matt 2026-12-22)
7. **The Log screen is removed.** Its saved entries stay in the database.

### When things go wrong

| What happens | What she sees |
|---|---|
| A site refuses to be read (Instagram probably will) | The link is kept; "This site doesn't let apps read its recipes. Add screenshots for the exact amounts." No invented ingredients. |
| No ingredient list in the screenshots | She stays on Find with "Couldn't find an ingredient list in those screenshots. Try clearer ones." |
| The reading service is down | From my head still reaches Check with her words kept, and can be saved. |
| The recipe is already in the Cookbook | "… is already in your Cookbook", with a button to plan that one. |
| She switches tabs or apps before saving | The recipe she was checking is still there when she returns. |

## 3. Approaches considered

- **A. Replace Log with a tab for adding (chosen).** Adding gets a front door, and one screen does the job.
- **B. Improve the Cookbook's + form and drop Log.** Less to build, but hides the step she does "in the wild" two taps deep.
- **C. Keep Log and add recipe options to it.** Two jobs on one screen, one of which nobody uses.

For history: relying on the cooked tick was rejected (nobody ticks); copying plans into the log was rejected (two copies that can disagree).

## 4. Not doing

- **Appearing in the iPhone Share menu.** Home-screen web apps [can't](https://firt.dev/notes/pwa-ios/). She screenshots or copies, then opens the app.
- **Nutrition tracking or export.** Already a North Star non-goal.
- **Deleting the log's data**, or any database change. Neither phase needs a migration.
- **Changing "Didn't get to these".** It still lists unticked dinners from the last two weeks. So a dinner can count as eaten for suggestions and also appear there; that only lets her re-add it by hand. (INFERRED; worth revisiting after real use)
- **Reading videos.**

## 5. Trade-offs to know about

- A planned dinner that was skipped but never removed counts as eaten, so it won't be *suggested* for a week. She can still add it herself. That's a smaller mistake than suggesting last week's dinner.
- Log's feedback button (an email link) goes with it. This also removes Matt's email address from that file.

## 6. Acceptance criteria

**Phase 1**
- 1.1 A recipe planned 3 days before today, unticked and unlogged, is not suggested for an empty day.
- 1.2 Viewing next week, a recipe planned for this week is not suggested.
- 1.3 After a dinner is removed or moved, the next suggestion no longer counts it on its old date.
- 1.4 "Last cooked" shows the latest past planned or logged date. Today's and future dinners don't count.
- 1.5 The same recipe logged and planned on one date counts once.

**Phase 2**
- 2.1 Screenshots of a recipe reach Check with name, ingredients and servings filled in, and save as `screenshot`.
- 2.2 "Chicken and rice, a pound of chicken thighs, broccoli" reaches Check with a name and with chicken thighs at 1 pound; saves as `estimated`, her words in notes.
- 2.3 A readable link saves as `page`; a refused link keeps the link and shows no ingredients.
- 2.4 After saving, Pick a night adds the recipe to that day, and Maybe adds it with no date.
- 2.5 A duplicate name saves nothing and offers to plan the existing recipe.
- 2.6 An unsaved Check survives a tab switch and a reload.
- 2.7 The app opens on the Prep Table; there is no Log tab; the Cookbook's + opens Forage.
- 2.8 Sara adds one recipe from Instagram screenshots and one from her head on her phone, without help.

import { test, expect } from '@playwright/test'
import { installFakeSupabase, signIn } from './support/fakeSupabase.js'

// PRD-009: add a recipe from her own words, plan it, and find it in the
// Cookbook. The database is the stateful fake; the AI read is a canned answer.

const READ = {
  components: {
    name: 'Chicken and Rice', cuisine_type: 'American', flavor_profile: 'Savory', proteins: ['Chicken'], cooking_method: 'Baked',
    main_carb: 'Rice', dietary_tags: [], dairy_components: [], vegetables: ['Broccoli'], fruits: [], prep_time_minutes: 30,
    ingredients_structured: [
      { name: 'chicken thighs', quantity: '1', unit: 'lb', notes: null },
      { name: 'rice', quantity: '1', unit: 'cup', notes: null },
      { name: 'broccoli', quantity: '1', unit: 'head', notes: null },
    ],
    ingredients_classified: null, servings: 4, servings_inferred: true,
  },
}
const WORDS = 'Chicken and rice, a pound of chicken thighs, broccoli'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test('add a recipe from her head, plan it, see it in the Cookbook', async ({ page }) => {
  const asked = []
  await installFakeSupabase(page, { now: () => new Date() })
  await page.route('**/api/analyze-recipe', (route) => {
    asked.push(route.request().postDataJSON())
    return route.fulfill({ json: READ })
  })
  await page.goto('/')
  await signIn(page)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Next week' })).toBeVisible() // opens on the Prep Table

  await page.getByRole('button', { name: 'Cookbook' }).click()
  await page.getByRole('button', { name: 'Add a new recipe' }).click()
  await page.getByRole('button', { name: /From my head/ }).click()
  await page.getByLabel('Say it or type it').fill(WORDS)
  await page.getByRole('button', { name: 'Next' }).click()

  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Chicken and Rice')
  await expect(page.getByText('chicken thighs — 1 lb')).toBeVisible()
  await expect(page.getByText('Amounts are a guess')).toBeVisible()
  expect(asked.at(-1).description).toBe(WORDS)

  // iOS may close the app while she's in Instagram: the recipe is still there.
  await page.reload()
  await page.getByRole('button', { name: 'Forage' }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Chicken and Rice')
  await page.route('**/api/normalize-meal-name', (route) => route.fulfill({ json: { corrected: 'Chicken and Rice' } }))
  await page.getByRole('button', { name: 'Save to Cookbook' }).click()

  await page.getByRole('button', { name: /Put it on the Maybe list/ }).click()
  await expect(page.getByText('Chicken and Rice is on the Maybe list')).toBeVisible()
  await page.getByRole('button', { name: 'Prep Table' }).click()
  await page.getByRole('tab', { name: /Maybe/ }).click()
  await expect(page.getByText('Chicken and Rice').first()).toBeVisible()

  await page.getByRole('button', { name: 'Forage' }).click()
  await page.getByRole('button', { name: /Chicken and Rice/ }).click()
  await expect(page.getByText(WORDS)).toBeVisible() // its card, open, with her words in the notes
})

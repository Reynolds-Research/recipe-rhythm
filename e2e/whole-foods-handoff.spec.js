import { test, expect } from '@playwright/test'
import { installFakeSupabase, signIn, ymd, addDaysYmd, HOUSEHOLD } from './support/fakeSupabase.js'

// "Send to Whole Foods" is a real web form, so only a real browser shows that
// the list leaves the app. Amazon is faked: nothing reaches the real site.

const today = ymd(new Date())
const sunday = addDaysYmd(today, -new Date().getDay())
const LIST = 'list-1'

const names = ['bell pepper', 'avocado', 'jalapeño', 'green onions', 'lemon', 'lime', 'tomato', 'cucumber', 'zucchini', 'cabbage', 'carrot', 'celery']
const items = [
  ...names.map((name) => ({ name, quantity: '2', section: 'Produce' })),
  { name: 'boneless skinless chicken thighs', quantity: '1½ lb', section: 'Meat & Seafood' },
  { name: 'cumin', quantity: '1 container', section: 'Pantry', assumed: true },
  { name: 'paper towels', quantity: null, section: 'Other', is_adhoc: true },
].map((item, i) => ({
  id: `item-${i}`, list_id: LIST, recipe_quantity: null, assumed: false, is_adhoc: false, is_bought: false,
  created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(), ...item,
}))

const seed = {
  planned_meals: [{
    id: 'pm-1', household_id: HOUSEHOLD, planned_on: today, position: 0, name: 'Shrimp Tacos',
    vault_id: null, is_wildcard: false, source_url: null, cooked: false, cooked_at: null,
    assigned_to: null, assigned_at: null, user_id: 'test-user', created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }],
  week_days: [],
  week_confirmations: [{
    id: 'wc-1', household_id: HOUSEHOLD, starts_on: sunday, ends_on: addDaysYmd(sunday, 6),
    user_id: 'test-user', confirmed_at: new Date().toISOString(), changed_at: null, grocery_list_id: LIST,
  }],
  grocery_lists: [{ id: LIST, household_id: HOUSEHOLD, user_id: 'test-user' }],
  grocery_list_items: items,
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test('Send to Whole Foods: in view while the list scrolls, posts the list, then says it was sent', async ({ page, context }) => {
  const posts = []
  await context.route('https://www.amazon.com/**', (route) => {
    posts.push(route.request())
    return route.fulfill({ contentType: 'text/html', body: '<h1>Fake Amazon</h1>' })
  })
  await installFakeSupabase(page, { now: () => new Date(), seed })
  await page.goto('/')
  await signIn(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Prep Table/ }).first().click()
  await page.getByRole('button', { name: /Grocery list/ }).click()

  const send = page.getByRole('button', { name: 'Send to Whole Foods' })
  await page.waitForTimeout(1500) // the sheet slides up
  await expect(send).toBeInViewport({ ratio: 1 })
  // The end of a long list can still be reached above the bar.
  const lastControl = page.getByLabel('Add your own item')
  await lastControl.scrollIntoViewIfNeeded()
  await expect(send).toBeInViewport({ ratio: 1 })
  const [last, bar] = [await lastControl.boundingBox(), await send.boundingBox()]
  expect(last.y + last.height).toBeLessThanOrEqual(bar.y)

  const [amazon] = await Promise.all([context.waitForEvent('page'), send.tap()])
  await expect(amazon.getByText('Fake Amazon')).toBeVisible()
  expect(posts).toHaveLength(1)
  expect(posts[0].method()).toBe('POST')
  const { ingredients } = JSON.parse(new URLSearchParams(posts[0].postData()).get('ingredients'))
  expect(ingredients).toHaveLength(14) // all but the assumed cumin
  expect(ingredients).toContainEqual({ name: 'jalapeño', quantityList: [{ unit: 'count', amount: 2 }] })
  expect(ingredients).toContainEqual({ name: 'boneless chicken thighs', quantityList: [{ unit: 'pounds', amount: 1.5 }] })

  await expect(page.getByText(/^Sent to Whole Foods at/)).toBeInViewport({ ratio: 1 })
  const [second] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Send again' }).tap()])
  await expect(second.getByText('Fake Amazon')).toBeVisible()
})

// The iPhone app can't hand Safari a form, only an address (PRD-010).
test('the stepping-stone page posts the list it was given, and says so when there is none', async ({ page }) => {
  const posts = []
  await page.route('https://www.amazon.com/**', (route) => {
    posts.push(route.request())
    return route.fulfill({ contentType: 'text/html', body: '<h1>Fake Amazon</h1>' })
  })
  const list = JSON.stringify({ ingredients: [{ name: 'jalapeño & lime', quantityList: [{ unit: 'count', amount: 2 }] }] })
  await page.goto(`/whole-foods.html#${encodeURIComponent(list)}`)
  await expect(page.getByText('Fake Amazon')).toBeVisible()
  expect(posts[0].method()).toBe('POST')
  expect(new URLSearchParams(posts[0].postData()).get('ingredients')).toBe(list)

  await page.goto('/whole-foods.html')
  await expect(page.getByText(/There’s no list here/)).toBeVisible()
  expect(posts).toHaveLength(1)
})

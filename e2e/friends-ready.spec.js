import { test, expect } from '@playwright/test'
import { installFakeSupabase, signIn, HOUSEHOLD, HER, MATT } from './support/fakeSupabase.js'

/**
 * What a friend meets (PRD-010 phase 2): the privacy policy, the AI question,
 * and deleting the account, in a real browser.
 *
 *   npx playwright test e2e/friends-ready.spec.js
 */
const shot = (page, name) => page.screenshot({ path: `e2e-results/friends-ready/${name}.png` })
const NEW_FRIEND = { ...HER, user_metadata: {} }
const friendsLook = { households: [{ id: HOUSEHOLD, name: 'My kitchen', look: 'recipe-rhythm' }] }

async function start(page, { user = HER, members, seed = friendsLook } = {}) {
  await page.setViewportSize({ width: 390, height: 844 })
  const db = await installFakeSupabase(page, { now: () => new Date(), user, members, seed })
  const calls = []
  await page.route('**/api/**', (route) => {
    calls.push(new URL(route.request().url()).pathname)
    return route.fulfill({ json: { components: { name: 'Tacos', servings: 4 }, deleted: true } })
  })
  await page.route('**/auth/v1/user*', async (route) => {
    const sent = route.request().method() === 'PUT' ? route.request().postDataJSON() : {}
    user = { ...user, user_metadata: { ...user.user_metadata, ...sent.data } }
    return route.fulfill({ json: user })
  })
  await page.route('**/auth/v1/logout*', (route) => route.fulfill({ status: 204 }))
  await page.goto('/')
  await signIn(page, user)
  await page.reload()
  return { calls, db }
}

const describeTacos = async (page) => {
  await page.getByRole('button', { name: 'Forage', exact: true }).click()
  await page.getByText('Say or type what goes in it').click()
  await page.getByRole('textbox').filter({ visible: true }).first().fill('tacos, with beef and lime')
  await page.getByRole('button', { name: 'Next' }).filter({ visible: true }).click()
}

const settings = async (page) => {
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()
}

test('the privacy policy has its own address, and opens from sign-in', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installFakeSupabase(page, { now: () => new Date() })
  await page.goto('/')
  await shot(page, '1-sign-in')
  await page.getByRole('button', { name: 'Privacy policy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible()
  await page.goto('/privacy')
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible()
  await shot(page, '2-privacy')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByPlaceholder('Email address')).toBeVisible()
})

test('nothing goes to the AI before Allow; then it isn’t asked again', async ({ page }) => {
  const { calls } = await start(page, { user: NEW_FRIEND })
  await describeTacos(page)
  await expect(page.getByRole('heading', { name: 'OK to use AI on your recipes?' })).toBeVisible()
  await page.waitForTimeout(600) // the sheet slides in
  await shot(page, '3-ai-question')
  expect(calls).toEqual([])
  await page.getByRole('button', { name: 'Allow', exact: true }).click()
  await expect.poll(() => calls).toContain('/api/analyze-recipe')
  await page.reload()
  await settings(page)
  await expect(page.getByRole('switch')).toBeChecked()
  await page.getByRole('button', { name: 'Privacy policy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible()
})

test('Don’t allow: nothing is sent, and saving and planning still work', async ({ page }) => {
  const { calls } = await start(page, { user: NEW_FRIEND })
  await describeTacos(page)
  await page.getByRole('button', { name: 'Don’t allow' }).click()
  await expect(page.getByText(/AI help is turned off.*You can still save it/)).toBeVisible()
  await page.waitForTimeout(600)
  await shot(page, '4-ai-off')
  await page.getByLabel('Name', { exact: true }).fill('Beef Tacos')
  await page.getByRole('button', { name: 'Save to Cookbook' }).click()
  await page.getByRole('button', { name: /Put it on the Maybe list/ }).click()
  await expect(page.getByText('Beef Tacos is on the Maybe list')).toBeVisible()
  await page.getByRole('button', { name: 'Prep Table' }).click()
  await page.getByRole('tab', { name: /Maybe/ }).click()
  await expect(page.getByText('Beef Tacos').first()).toBeVisible()
  expect(calls).toEqual([])
})

test('deleting the account ends on the sign-in page and clears the phone', async ({ page }) => {
  const { calls } = await start(page)
  await settings(page)
  await page.getByRole('button', { name: 'Delete my account' }).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await shot(page, '5-settings')
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByText(/will all be deleted/)).toBeVisible()
  await page.getByLabel('Type DELETE to confirm').fill('delete')
  await page.waitForTimeout(600)
  await shot(page, '6-delete')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByText('Your account has been deleted.')).toBeVisible()
  await shot(page, '7-deleted')
  expect(calls).toEqual(['/api/delete-account'])
  expect(await page.evaluate(() => localStorage.getItem('sb-localhost-auth-token'))).toBeNull()
  await page.reload()
  await expect(page.getByPlaceholder('Email address')).toBeVisible()
})

test('someone who shares a kitchen is told it stays', async ({ page }) => {
  await start(page, { user: MATT, members: [{ user_id: MATT.id, display_name: 'Matt' }, { user_id: HER.id, display_name: 'Sara' }] })
  await settings(page)
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByText(/The kitchen stays with Sara/)).toBeVisible()
  await page.waitForTimeout(600)
  await shot(page, '8-delete-shared')
})

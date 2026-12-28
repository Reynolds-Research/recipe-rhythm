import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'
import { installFakeSupabase, HER, HOUSEHOLD } from './support/fakeSupabase.js'

/**
 * "Forgot password" in a real browser, with the real Supabase client talking
 * to a fake server (PRD-010 2.7): the code, and the link that Supabase's
 * standard email has.
 *
 *   npx playwright test e2e/forgot-password.spec.js
 */
const shot = async (page, name) => {
  await page.waitForTimeout(800) // the page fades in
  await page.screenshot({ path: `e2e-results/forgot-password/${name}.png` })
}
const GOOD_CODE = '123456'

/** The kind of sign-in pass Supabase gives out, readable but not real. */
function pass() {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const expires = Math.floor(Date.now() / 1000) + 3600
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: HER.id, exp: expires })}.c2ln`
}
const session = () => ({ access_token: pass(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: HER })

async function start(page) {
  await page.setViewportSize({ width: 390, height: 844 })
  await installFakeSupabase(page, {
    now: () => new Date(), seed: { households: [{ id: HOUSEHOLD, name: 'x', look: 'recipe-rhythm' }] },
  })
  const sent = { recover: [], password: [] }
  await page.route('**/auth/v1/recover*', (route) => {
    sent.recover.push(route.request().postDataJSON().email)
    return route.fulfill({ json: {} })
  })
  await page.route('**/auth/v1/verify*', (route) => {
    const { token, type, email } = route.request().postDataJSON()
    const ok = token === GOOD_CODE && type === 'recovery' && email === HER.email
    return ok
      ? route.fulfill({ json: session() })
      : route.fulfill({ status: 403, json: { error_code: 'otp_expired', msg: 'Token has expired or is invalid' } })
  })
  await page.route('**/auth/v1/user*', (route) => {
    if (route.request().method() === 'PUT') sent.password.push(route.request().postDataJSON().password)
    return route.fulfill({ json: HER })
  })
  return sent
}

const choosePassword = async (page) => {
  await expect(page.getByLabel('New password')).toBeVisible()
  await page.getByLabel('New password').fill('a-new-password')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('button', { name: 'Prep Table' })).toBeVisible()
}

test('email, code, new password, and into the app', async ({ page }) => {
  const sent = await start(page)
  await page.goto('/')
  await page.getByPlaceholder('Email address').fill(HER.email)
  await shot(page, '1-sign-in')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await shot(page, '2-email')
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await expect(page.getByLabel('Code from the email')).toBeVisible()
  expect(sent.recover).toEqual([HER.email])

  await page.reload() // the phone restarted the app while she was in Mail
  await page.getByLabel('Code from the email').fill('999999')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('alert')).toContainText('didn’t work')
  await shot(page, '3-code')
  await page.getByLabel('Code from the email').fill(GOOD_CODE)
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByLabel('New password')).toBeVisible()
  await shot(page, '4-new-password')
  await page.reload()
  await choosePassword(page)
  expect(sent.password).toEqual(['a-new-password'])
  await page.reload()
  await expect(page.getByRole('button', { name: 'Prep Table' })).toBeVisible()
})

test('a reset link also asks for a new password', async ({ page }) => {
  const sent = await start(page)
  // Notes it if the app itself shows, even for a moment, before the new password.
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('nav')) window.appShown = true
    }).observe(document, { childList: true, subtree: true })
  })
  const s = session()
  await page.goto(`/#access_token=${s.access_token}&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery`)
  await expect(page.getByLabel('New password')).toBeVisible()
  expect(await page.evaluate(() => window.appShown)).toBeUndefined()
  await choosePassword(page)
  expect(sent.password).toEqual(['a-new-password'])
})

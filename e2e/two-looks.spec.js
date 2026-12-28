import { test, expect } from '@playwright/test'
import { installFakeSupabase, signIn, HOUSEHOLD } from './support/fakeSupabase.js'

/**
 * The two looks in a real browser: what the page shows, and what the browser
 * reads for the tab and a new home screen shortcut.
 *
 *   npx playwright test e2e/two-looks.spec.js
 */
const shortcut = (page) => page.evaluate(() => ({
  tab: document.title,
  name: document.querySelector('meta[name="apple-mobile-web-app-title"]').content,
  icon: document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'),
}))

const HOUSEHOLDS = [
  { look: 'for-my-wife', name: 'For My Wife', logo: 'heart', icon: '/icons/apple-touch-icon.png', letter: 1 },
  { look: 'recipe-rhythm', name: 'Recipe Rhythm', logo: 'simmer', icon: '/icons/recipe-rhythm-apple-touch-icon.png', letter: 0 },
]

for (const h of HOUSEHOLDS) {
  test(`${h.name}: every screen, the tab and the shortcut agree`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 760 })
    await installFakeSupabase(page, {
      now: () => new Date(), seed: { households: [{ id: HOUSEHOLD, name: 'x', look: h.look }] },
    })

    // Nobody has signed in on this phone yet.
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Recipe Rhythm' })).toBeVisible()
    await page.screenshot({ path: `e2e-results/two-looks/${h.look}-1-new-phone.png` })

    await signIn(page)
    await page.reload()
    for (const tab of ['Prep Table', 'Cookbook', 'Forage']) {
      await page.getByRole('button', { name: tab, exact: true }).click()
      await expect(page.getByRole('heading', { name: h.name }).filter({ visible: true })).toBeVisible()
      await expect(page.locator(`[data-logo="${h.logo}"]`).filter({ visible: true })).toBeVisible()
      await page.screenshot({ path: `e2e-results/two-looks/${h.look}-2-${tab}.png` })
    }
    expect(await shortcut(page)).toEqual({ tab: h.name, name: h.name, icon: h.icon })

    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Your name' })).toBeVisible()
    await expect(page.getByText('A Love Letter to my Wife!')).toHaveCount(h.letter)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.screenshot({ path: `e2e-results/two-looks/${h.look}-3-settings.png` })

    // Signed out: this phone remembers.
    await page.evaluate(() => localStorage.removeItem('sb-localhost-auth-token'))
    await page.reload()
    await expect(page.getByPlaceholder('Email address')).toBeVisible()
    await expect(page.getByRole('heading', { name: h.name })).toBeVisible()
    await page.screenshot({ path: `e2e-results/two-looks/${h.look}-4-signed-out.png` })
  })
}

import { expect, test } from '@playwright/test'

// Regressed three times: in a brand-new tab, Enter at 100% must dismiss the loader with no click first.
test('fresh tab: Enter at 100% enters the site, sound stays off', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await expect(page.locator('.boot-enter')).toBeFocused()
  expect(await page.evaluate(() => document.activeElement?.className)).toBe('boot-enter') // not the inert name link behind it
  expect(await page.evaluate(() => (document.querySelector('.top a, header a') as HTMLElement | null)?.closest('[inert]') != null)).toBe(true)
  await page.keyboard.press('Enter')
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await expect(page.locator('.pill[aria-pressed]')).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0) // shell usable again
})

test('titles follow the station; Reduce motion swaps in the static page live and is remembered', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await page.keyboard.press('Enter')
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await expect(page).toHaveTitle('Deepanshu Lathar — From product question to shipped software')
  await page.keyboard.press('2')
  await expect(page).toHaveTitle('About — Deepanshu Lathar', { timeout: 5_000 })
  await page.locator('.foot-motion').click()
  await expect(page.locator('html')).toHaveClass(/no-webgl/)
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/no-webgl/)
  await expect(page.locator('.foot-motion')).toHaveAttribute('aria-pressed', 'true')
})

// A visitor's browser stalled on one 3D asset and the loader sat below 100% forever: a hung asset must not lock them out.
for (const how of ['Enter', 'scroll'] as const) {
  test(`one asset never finishes: ENTER still appears, ${how} gets in`, async ({ page }) => {
    await page.route('**/media/gapl/poster.avif', () => {}) // never answered
    await page.goto('/')
    await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 15_000 })
    await expect(page.locator('.boot-enter')).toBeFocused()
    if (how === 'Enter') await page.keyboard.press('Enter')
    else await page.mouse.wheel(0, 400)
    await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  })
}

import { expect, test } from '@playwright/test'

// Regressed three times: in a brand-new tab, Enter at 100% must dismiss the loader with no click first.
test('fresh tab: Enter at 100% enters the site, sound stays off', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await expect(page.locator('.boot-enter')).toBeFocused()
  expect(await page.evaluate(() => document.activeElement?.className)).toBe('boot-enter') // not the inert name link behind it
  // the header is either not mounted yet (Site loads after the loader) or inside the inert shell
  expect(await page.evaluate(() => { const a = document.querySelector('.top a, header a'); return !a || a.closest('[inert]') != null })).toBe(true)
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
  await expect(page).toHaveTitle("Deepanshu Lathar — Founder's Office & Product Builder | Delhi NCR")
  await expect(page.locator('h1')).toHaveText(["Deepanshu Lathar — Founder's Office & Product Builder"])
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

// Walking through STACK steps the chips: PRODUCT on arrival, then each one in order, WEB & 3D last.
test('scrolling through STACK switches to the next chip', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await page.keyboard.press('Enter')
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await page.keyboard.press('3')
  const sel = page.locator('#stack .chip[aria-selected="true"]')
  await expect(sel).toHaveText('PRODUCT', { timeout: 5_000 })
  const seen = ['PRODUCT']
  for (let i = 0; i < 60 && seen.at(-1) !== 'WEB & 3D'; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(150)
    const t = (await sel.textContent())!.trim()
    if (t !== seen.at(-1)) seen.push(t)
  }
  expect(seen).toEqual(['PRODUCT', 'GROWTH', 'INTERNAL TOOLS', 'AI AUTOMATION', 'WEB & 3D'])
})

// An early click or scroll used to hide ENTER for good and enter by itself.
for (const how of ['click', 'scroll'] as const) {
  test(`an early ${how} on the loader still shows ENTER`, async ({ page }) => {
    await page.goto('/')
    await page.locator('.boot').waitFor()
    how === 'click' ? await page.mouse.click(300, 200) : await page.mouse.wheel(0, 100)
    await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
    await expect(page.locator('.boot-enter')).toHaveCSS('opacity', '1')
    await page.waitForTimeout(600)
    await expect(page.locator('.boot-enter')).toBeVisible()
  })
}

// The soft snap pulled every slow notch back to the CONTACT line, so walking back never reached the projects.
test('scrolling back up from CONTACT, one slow notch at a time, returns to WORK', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await page.keyboard.press('Enter')
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await page.keyboard.press('6')
  await expect(page).toHaveTitle(/^Contact/, { timeout: 8_000 })
  await page.waitForTimeout(1500)
  for (let i = 0; i < 24 && !/^Work/.test(await page.title()); i++) {
    await page.mouse.wheel(0, -500)
    await page.waitForTimeout(1200) // past the 400 ms idle and the 0.6 s snap
  }
  await expect(page).toHaveTitle(/^Work/)
})

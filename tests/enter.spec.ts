import { expect, test, type Page } from '@playwright/test'

// The gate opens by itself; the hero is only visible once it has.
const inside = async (page: Page, timeout = 45_000) => {
  await expect(page.locator('.hero-copy')).toBeVisible({ timeout })
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
}

test('nobody touches anything: the gate opens by itself, sound stays off, the page is usable', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-enter')).toBeFocused()
  await inside(page)
  await expect(page.locator('.sound')).toHaveAttribute('aria-label', 'Sound off')
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0) // shell usable again
})

test('titles follow the station; Reduce motion swaps in the static page live and is remembered', async ({ page }) => {
  await page.goto('/')
  await inside(page)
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
test('one asset never finishes: the gate still opens', async ({ page }) => {
  await page.route('**/media/gapl/poster.avif', () => {}) // never answered
  await page.goto('/')
  await inside(page, 15_000)
})

// Walking through STACK steps the chips: PRODUCT on arrival, then each one in order, WEB & 3D last.
test('scrolling through STACK switches to the next chip', async ({ page }) => {
  await page.goto('/')
  await inside(page)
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

// Asking to come in before the gate opens by itself: the hung asset holds it shut until 4 s, a gesture opens it sooner.
for (const how of ['Enter', 'ArrowDown', 'click', 'scroll'] as const) {
  test(`an early ${how} opens the gate at once`, async ({ page }) => {
    await page.route('**/media/gapl/poster.avif', () => {})
    await page.goto('/')
    await page.locator('.boot').waitFor()
    const t0 = Date.now()
    await page.waitForFunction(() => document.querySelector('canvas'))
    how === 'click' ? await page.mouse.click(300, 200) : how === 'scroll' ? await page.mouse.wheel(0, 100) : await page.keyboard.press(how)
    await inside(page, 3_500 - (Date.now() - t0))
  })
}

// The soft snap pulled every slow notch back to the CONTACT line, so walking back never reached the projects.
test('scrolling back up from CONTACT, one slow notch at a time, returns to WORK', async ({ page }) => {
  await page.goto('/')
  await inside(page)
  await page.keyboard.press('6')
  await expect(page).toHaveTitle(/^Contact/, { timeout: 8_000 })
  await page.waitForTimeout(1500)
  for (let i = 0; i < 24 && !/^Work/.test(await page.title()); i++) {
    await page.mouse.wheel(0, -500)
    await page.waitForTimeout(1200) // past the 400 ms idle and the 0.6 s snap
  }
  await expect(page).toHaveTitle(/^Work/)
})

// The wheel lock used to reset on every slide, so one trackpad flick ran through several projects.
test('case viewer: one flick, momentum included, turns one project', async ({ page }) => {
  await page.goto('/work/gapl')
  await expect(page.getByRole('dialog', { name: 'Gapl' })).toBeVisible({ timeout: 45_000 })
  await page.waitForTimeout(1000)
  await page.mouse.move(800, 400)
  for (let k = 0; k < 90; k++) {
    await page.mouse.wheel(0, 120 * Math.exp(-k / 25) + 1)
    await page.waitForTimeout(16)
  }
  await page.waitForTimeout(500)
  expect(new URL(page.url()).pathname).toBe('/work/spraykart')
  await page.mouse.wheel(0, 120) // a second gesture still works
  await expect(page).toHaveURL(/\/work\/lputv$/)
})

// The sharper tier must never reach a visitor on the standard one: 1.5× pixels at most and no 2048 px boards.
test('?quality=low keeps the standard tier; Work has one pill and its filters live in the list', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage()
  const big: string[] = []
  page.on('request', (r) => void (r.url().includes('poster-2048') && big.push(r.url())))
  await page.goto('/?quality=low')
  await inside(page)
  await page.keyboard.press('5')
  await expect(page.locator('.work-pill')).toHaveCSS('opacity', '1', { timeout: 10_000 })
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => { const c = document.querySelector('canvas')!; return c.width / c.clientWidth })).toBeCloseTo(1.5, 1)
  expect(big).toEqual([])
  await page.locator('.work-pill').click()
  const rows = page.locator('.case-list tbody tr:has(td + td)')
  await rows.first().waitFor()
  const all = await rows.count()
  await page.locator('.list-filter .chip', { hasText: '3D' }).click()
  expect(await rows.count()).toBeLessThan(all)
})

// The sharper tier: 2× pixels and at most 3 sharp boards near the camera.
test('?quality=high renders at 2× and swaps in at most 3 sharp boards', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage()
  await page.goto('/?quality=high&debug')
  await inside(page)
  await page.keyboard.press('5')
  await expect(page.locator('.work-pill')).toHaveCSS('opacity', '1', { timeout: 10_000 })
  await page.waitForTimeout(2500)
  expect(await page.evaluate(() => { const c = document.querySelector('canvas')!; return c.width / c.clientWidth })).toBeCloseTo(2, 1)
  const sharp = await page.evaluate(() => (window as unknown as { __wall: { sharp(): number } }).__wall.sharp())
  expect(sharp).toBeGreaterThan(0)
  expect(sharp).toBeLessThanOrEqual(3)
})

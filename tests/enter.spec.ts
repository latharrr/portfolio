import { expect, test, type Page } from '@playwright/test'
import { ROLE } from '../src/data/content'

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
  await expect(page).toHaveTitle(`Deepanshu Lathar — ${ROLE} | Delhi NCR`)
  await expect(page.locator('h1')).toContainText(['Deepanshu Lathar'])
  await page.keyboard.press('2')
  await expect(page).toHaveTitle('About — Deepanshu Lathar', { timeout: 5_000 })
  await page.locator('.foot-motion').click()
  await expect(page.locator('html')).toHaveClass(/no-webgl/)
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/no-webgl/)
  await expect(page.locator('.foot-motion')).toHaveAttribute('aria-pressed', 'true')
})

// The CV link: the plain page, work first, no canvas; its 3D button leaves it for good.
test('?view=read opens the quick read, and the walk is one click away', async ({ page }) => {
  await page.goto('/?view=read')
  await expect(page.locator('.quick h1')).toHaveText('Deepanshu Lathar')
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('.q-case')).toHaveCount(9)
  await page.locator('.q-case .q-shot').first().click()
  await expect(page).toHaveURL(/\/work\/picapool-ops/)
  await expect(page.locator('.case[data-on]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.case')).toHaveCount(0)
  await page.locator('.bar .read').click()
  await inside(page)
  await expect(page).not.toHaveURL(/view=read/)
})

// The walk once ran on Date.now() and every frame moved a slightly wrong distance (4% on average): visible judder.
test('a steady scroll moves the walk evenly, frame by frame', async ({ page }) => {
  await page.goto('/?quality=low')
  await inside(page)
  const err = await page.evaluate(async () => {
    const { lenis, walk } = await import('/src/lib/lenis.ts' as string)
    lenis.scrollTo(lenis.limit * 0.2, { duration: 5, easing: (x: number) => x, force: true })
    await new Promise((r) => setTimeout(r, 2500))
    const v: number[] = []
    let t = 0, p = 0
    await new Promise<void>((done) => {
      const f = (now: number) => {
        const dt = now - t
        if (t && dt > 4 && dt < 30) v.push((walk.p - p) / dt)
        ;(t = now), (p = walk.p), v.length < 90 ? requestAnimationFrame(f) : done()
      }
      requestAnimationFrame(f)
    })
    const mean = v.reduce((a, b) => a + b, 0) / v.length
    return v.reduce((a, b) => a + Math.abs(b - mean), 0) / v.length / mean
  })
  expect(err).toBeLessThan(0.01)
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
  await expect(sel).toHaveText('Product', { timeout: 5_000 })
  const seen = ['Product']
  for (let i = 0; i < 60 && seen.at(-1) !== 'Web & 3D'; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(150)
    const t = (await sel.textContent())!.trim()
    if (t !== seen.at(-1)) seen.push(t)
  }
  expect(seen).toEqual(['Product', 'Growth', 'Internal tools', 'AI automation', 'Web & 3D'])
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

// The toy: a click throws a crab, sweeping the wall turns its slats, and a crab lobbed into the crate counts.
test('crabs can be thrown, the walls played and the crate filled', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.goto('/?quality=low')
  await inside(page)
  await page.waitForTimeout(2500)
  await page.locator('.pill.sound').click()
  await page.mouse.click(760, 380)
  await expect(page.locator('.hear')).toHaveCount(0) // sound is on already: nothing to offer
  const walkTo = (m: number) => page.evaluate(async (p) => { const { lenis, toS } = await import('/src/lib/lenis.ts' as string); lenis.scrollTo(toS(p) * lenis.limit, { immediate: true, force: true }) }, m / 250)
  await walkTo(36)
  await page.waitForTimeout(2500)
  const before = await page.screenshot({ clip: { x: 0, y: 150, width: 500, height: 400 } })
  for (let x = 560; x >= 190; x -= 15) (await page.mouse.move(x, 330), await page.waitForTimeout(16))
  expect((await page.screenshot({ clip: { x: 0, y: 150, width: 500, height: 400 } })).equals(before)).toBe(false)
  await walkTo(250)
  await expect(page.locator('.aim')).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(1500)
  for (let i = 0; i < 12; i++) (await page.mouse.click(925 + (i % 5) * 22, 420 + (i % 3) * 14), await page.waitForTimeout(120))
  await expect(page.locator('.aim b')).toBeVisible()
  expect(errors).toEqual([])
})

// The companion: he answers a poke, can be picked up and thrown, and comes back to his place. His buddy is at his side, and a
// crab dropped by a click finds its feet and joins them.
test('the companion can be poked and thrown, and crabs crowd round him', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.goto('/?quality=low')
  await inside(page)
  const says = page.locator('.says')
  await expect(says).toHaveText(/mini Deepanshu/, { timeout: 10_000 })
  const pal = () => page.evaluate(async () => { const { pal } = await import('/src/lib/pal.ts' as string); return { x: pal.x, y: pal.y, z: pal.z } })
  const spot = () => page.evaluate(async () => {
    const { pal } = await import('/src/lib/pal.ts' as string)
    const on: number[][] = []
    for (let y = 60; y < innerHeight; y += 10) for (let x = 0; x < innerWidth; x += 10) if (pal.under(x, y)) on.push([x, y])
    return on[on.length >> 1]
  })
  await page.waitForTimeout(3000)
  const home = await pal()
  let [x, y] = await spot()
  await page.mouse.click(x, y)
  await expect(says).toHaveText(/tickles/)
  await page.waitForTimeout(1500)
  ;[x, y] = await spot()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 150, y - 200, { steps: 12 })
  await expect.poll(async () => (await pal()).y).toBeGreaterThan(0.8)
  await page.mouse.up()
  await expect.poll(async () => { const p = await pal(); return p.y === 0 && Math.hypot(p.x - home.x, p.z - home.z) < 0.3 }, { timeout: 12_000 }).toBe(true)
  const beside = () => page.evaluate(async () => {
    const [{ pal }, { crabs }] = await Promise.all([import('/src/lib/pal.ts' as string), import('/src/three/crab.ts' as string)])
    return crabs.filter((c: { on: boolean; walk: boolean; p: { x: number; z: number } }) => c.on && c.walk && Math.hypot(c.p.x - pal.x, c.p.z - pal.z) < 2).length
  })
  await expect.poll(beside, { timeout: 12_000 }).toBe(1)
  ;[x, y] = await spot()
  await page.mouse.click(x + 160, y + 60)
  await expect.poll(beside, { timeout: 12_000 }).toBe(2)
  expect(errors).toEqual([])
})

// Nothing is fetched for sound until it is asked for; then the three stems load, and the button really turns it off again.
test('music loads only when sound is turned on, and goes quiet again', async ({ page }) => {
  const stems: string[] = [], log: string[] = []
  page.on('response', (r) => void (r.url().includes('/media/music/') && r.ok() && stems.push(r.url().split('/').pop()!)))
  page.on('console', (m) => void (m.text().includes('[sound]') && log.push(m.text())))
  await page.goto('/?quality=low&debug=1')
  await inside(page)
  expect(stems).toEqual([])
  await page.locator('.pill.sound').click()
  await expect.poll(() => log.some((l) => /dBFS -[12]\d\.\d ctx running/.test(l)), { timeout: 10_000 }).toBe(true) // audible, and well under clipping
  expect(stems.sort()).toEqual(['groove.m4a', 'keys.m4a', 'tune.m4a'])
  await page.locator('.pill.sound').click()
  await expect.poll(() => log.at(-1)).toContain('muted, ctx suspended')
})

// A phone's first screen looks complete: the cue says there is more below, starts the walk on a tap, then gets out of the way.
test('phones are told to swipe up', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true })).newPage()
  await page.goto('/?quality=low')
  await inside(page)
  await page.locator('.swipe').tap()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300)
  await expect(page.locator('.swipe')).toHaveCount(0)
})

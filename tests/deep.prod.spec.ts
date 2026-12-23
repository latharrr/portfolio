import { expect, test } from '@playwright/test'
import { ROLE } from '../src/data/content'
import { caseTitle, complete, projects } from '../src/data/projects'

const HOME = `Deepanshu Lathar — ${ROLE} | Delhi NCR`

// Production broke this: the case opened, then the visitor's Enter landed on its auto-focused ✕ and closed it to /#work.
test('deep link: /work/saathi → the Saathi case opens and keeps the URL', async ({ page }) => {
  await page.goto('/work/saathi')
  const dialog = page.getByRole('dialog', { name: 'Saathi' })
  await expect(dialog).toBeVisible({ timeout: 45_000 })
  expect(await page.evaluate(() => location.pathname)).toBe('/work/saathi')
  await page.keyboard.press('Enter') // a stray Enter must not close it
  await page.waitForTimeout(500)
  await expect(dialog).toBeVisible()
  expect(await page.evaluate(() => location.pathname)).toBe('/work/saathi')
})

test('a fresh visit with no hash starts at HOME, wherever the last visit stopped', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('.hero-copy')).toBeVisible({ timeout: 45_000 })
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 }) // keys count once the gate is gone
  await page.keyboard.press('4')
  await expect(page).toHaveTitle(/^Experience/, { timeout: 8_000 })
  const next = await context.newPage()
  await next.goto('/')
  await expect(next.locator('.hero-copy')).toBeVisible({ timeout: 45_000 })
  await expect(next.locator('.boot')).toHaveCount(0, { timeout: 5_000 }) // keys count once the gate is gone
  await next.waitForTimeout(1500)
  await expect(next).toHaveTitle(HOME)
  expect(await next.evaluate(() => location.hash)).toBe('')
})

test('the served HTML carries the content without JavaScript', async ({ request, browser }) => {
  const home = await (await request.get('/')).text()
  expect(home.match(/<h1/g)).toHaveLength(1)
  for (const p of projects) expect(home).toContain(p.name)
  for (const p of complete) {
    const page = await (await request.get(`/work/${p.slug}/index.html`)).text()
    expect(page).toContain(`<title>${caseTitle(p)}</title>`)
    expect(page.match(/<h1/g)).toHaveLength(1)
    expect(page).toMatch(new RegExp(`<h1[^>]*>${p.name}`))
    const ld = JSON.parse(page.match(/ld\+json">(.*?)<\/script>/)![1])
    expect(ld['@graph'][0].mainEntityOfPage).toBe(`https://deepanshulathar.com/work/${p.slug}`)
    expect(home).toContain(`href="/work/${p.slug}"`)
  }
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
  await page.goto('/')
  await expect(page.locator('.prerender')).toHaveCSS('opacity', '1')
})

// Google's crawler has no WebGL: it used to get the home page at every /work/<slug>. It must get the case study itself.
test('without the 3D walk a /work link is its own page, and the plain home page links to every case', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await page.goto('/work/lputv/') // the slash is for vite preview, which else serves the home shell; Vercel needs none
  await expect(page.locator('html')).toHaveClass(/case-page/)
  await expect(page.locator('h1')).toHaveText(/^LpuTV/)
  await expect(page.locator('.prerender')).toHaveCSS('opacity', '1')
  await page.mouse.wheel(0, 900) // the page scrolls by itself: Lenis is gone
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300)
  await page.locator('.q-top a').first().click()
  for (const p of complete) await expect(page.locator(`.q-shot[href="/work/${p.slug}"]`)).toHaveCount(1)
})

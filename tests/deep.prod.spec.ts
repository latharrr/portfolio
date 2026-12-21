import { expect, test } from '@playwright/test'

const HOME = "Deepanshu Lathar — Founder's Office & Product Builder | Delhi NCR"

// Production broke this: the case opened, then the visitor's Enter landed on its auto-focused ✕ and closed it to /#work.
test('deep link: /work/saathi → Enter opens the Saathi case and keeps the URL', async ({ page }) => {
  await page.goto('/work/saathi')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Saathi' })
  await expect(dialog).toBeVisible({ timeout: 10_000 })
  expect(await page.evaluate(() => location.pathname)).toBe('/work/saathi')
  await page.keyboard.press('Enter') // a second, stray Enter must not close it either
  await page.waitForTimeout(500)
  await expect(dialog).toBeVisible()
  expect(await page.evaluate(() => location.pathname)).toBe('/work/saathi')
})

test('a fresh visit with no hash starts at HOME, wherever the last visit stopped', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await page.keyboard.press('Enter')
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await page.keyboard.press('4')
  await expect(page).toHaveTitle(/^Experience/, { timeout: 8_000 })
  const next = await context.newPage()
  await next.goto('/')
  await expect(next.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await next.keyboard.press('Enter')
  await expect(next.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await next.waitForTimeout(1500)
  await expect(next).toHaveTitle(HOME)
  expect(await next.evaluate(() => location.hash)).toBe('')
})

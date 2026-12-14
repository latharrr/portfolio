import { expect, test } from '@playwright/test'

// Regressed three times: in a brand-new tab, Enter at 100% must dismiss the loader with no click first.
test('fresh tab: Enter at 100% enters the site, sound stays off', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.boot-bar')).toHaveAttribute('aria-valuenow', '100', { timeout: 45_000 })
  await expect(page.locator('.boot-enter')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.boot')).toHaveCount(0, { timeout: 5_000 })
  await expect(page.locator('.pill[aria-pressed]')).toHaveAttribute('aria-pressed', 'false')
})

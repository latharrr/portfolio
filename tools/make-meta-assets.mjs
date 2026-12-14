// Favicon PNGs from public/favicon.svg, and public/og.jpg (1200×630) from the HOME frame of the running dev server.
// Run with `npx vite --port 5173` up: node tools/make-meta-assets.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/favicon.svg', 'utf8')
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
for (const [n, file] of [[180, 'apple-touch-icon.png'], [32, 'favicon-32.png']]) {
  const pg = await b.newPage({ viewport: { width: n, height: n } })
  await pg.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`)
  await pg.screenshot({ path: `public/${file}`, omitBackground: true })
  await pg.close()
}
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } })
await pg.goto('http://localhost:5173/')
await pg.locator('.boot-bar[aria-valuenow="100"]').waitFor({ timeout: 45000 })
await pg.keyboard.press('Enter')
await pg.locator('.boot').waitFor({ state: 'detached' })
await pg.waitForTimeout(3500) // hero copy reveal
await pg.addStyleTag({ content: '.foot, .meter, .meter-h { display: none !important; }' }) // no live clock in a still
await pg.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 })
await b.close()
console.log('made favicon-32.png, apple-touch-icon.png, og.jpg')

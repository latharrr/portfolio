// Favicons from public/favicon.svg (PNGs, favicon.ico, manifest icon), and public/og.jpg (1200×630) from the HOME frame
// of the running dev server. Run with `npx vite --port 5173` up: node tools/make-meta-assets.mjs  (icons only: add --icons)
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
const svg = readFileSync('public/favicon.svg', 'utf8')
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
const icon = async (n, square = false) => {
  const pg = await b.newPage({ viewport: { width: n, height: n } })
  await pg.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${square ? svg.replace('rx="14"', 'rx="0"') : svg}`)
  const png = await pg.screenshot({ omitBackground: true })
  await pg.close()
  return png
}
writeFileSync('public/favicon-32.png', await icon(32))
writeFileSync('public/apple-touch-icon.png', await icon(180, true)) // iOS rounds the corners itself
writeFileSync('public/assets/icon-512.png', await icon(512))
// favicon.ico: PNG entries at 16/32/48 behind a 6-byte header and one 16-byte directory entry each
const ico = await Promise.all([16, 32, 48].map(async (n) => [n, await icon(n)]))
const dir = Buffer.alloc(6 + 16 * ico.length)
dir.writeUInt16LE(1, 2), dir.writeUInt16LE(ico.length, 4)
let at = dir.length
ico.forEach(([n, png], i) => {
  const o = 6 + 16 * i
  dir[o] = n, dir[o + 1] = n, dir.writeUInt16LE(1, o + 4), dir.writeUInt16LE(32, o + 6)
  dir.writeUInt32LE(png.length, o + 8), dir.writeUInt32LE(at, o + 12), at += png.length
})
writeFileSync('public/favicon.ico', Buffer.concat([dir, ...ico.map(([, png]) => png)]))
if (process.argv.includes('--icons')) await b.close(), process.exit(0)
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } })
await pg.goto('http://localhost:5173/')
await pg.locator('.boot-bar[aria-valuenow="100"]').waitFor({ timeout: 45000 })
await pg.keyboard.press('Enter')
await pg.locator('.boot').waitFor({ state: 'detached' })
await pg.waitForTimeout(3500) // hero copy reveal
await pg.addStyleTag({ content: '.bar, .foot, .meter, .hero-cta, .cursor { display: none !important; } .hero-copy { left: 56px !important; bottom: 52px !important; }' }) // a poster, not a screenshot of controls
await pg.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 })
await b.close()
console.log('made favicons and og.jpg')

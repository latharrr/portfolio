// public/media/<slug>/og.jpg (1200×630) for every complete project: paper card, name + category line, the poster.
// The build's prerender (vite.config.ts) points /work/<slug>'s og:image at it. Rerun when a project or poster changes:
// node tools/make-og-cards.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
const vite = await createServer({ server: { middlewareMode: true }, logLevel: 'silent' })
const { complete, catLine } = await vite.ssrLoadModule('/src/data/projects.ts')
await vite.close()
const b64 = (f) => readFileSync(f).toString('base64')
const css = `@font-face{font-family:Archivo;font-weight:100 900;font-stretch:62% 125%;src:url(data:font/woff2;base64,${b64('public/fonts/archivo-var.woff2')})}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#F7F5F0;color:#14141A;display:flex;align-items:center;gap:56px;padding:0 64px;font-family:Archivo}
.t{flex:1;display:flex;flex-direction:column;gap:22px}.k{font:500 24px/1.35 Archivo;color:#55565E}
h1{font-weight:800;font-stretch:112%;font-size:72px;line-height:.95;letter-spacing:-.045em}
img{display:block;max-height:470px;max-width:600px;border:2px solid #14141A;border-radius:6px;box-shadow:0 18px 40px rgba(20,20,26,.18)}`
const b = await chromium.launch({ channel: 'chrome' })
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } })
for (const p of complete) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  await pg.setContent(`<style>${css}</style><div class="t"><p class="k">Case study</p><h1>${esc(p.name)}</h1><p class="k">${esc(catLine(p))}</p><p class="k" style="margin-top:28px">deepanshulathar.com/work/${p.slug}</p></div>
<img src="data:image/avif;base64,${b64(`public/media/${p.slug}/poster.avif`)}">`)
  await pg.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]))
  await pg.screenshot({ path: `public/media/${p.slug}/og.jpg`, type: 'jpeg', quality: 84 })
}
await b.close()
console.log(`made ${complete.length} og.jpg cards`)

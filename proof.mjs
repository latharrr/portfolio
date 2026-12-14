import { chromium } from '@playwright/test'
const off = `(() => { const o=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){ return String(t).startsWith('webgl')?null:o.call(this,t,...a) } })()`
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const ctx = await b.newContext({ viewport:{width:1280,height:800}, deviceScaleFactor:1, acceptDownloads:false })
await ctx.addInitScript(off)
const p = await ctx.newPage()
await p.goto('https://deepanshulathar.com/', { waitUntil:'domcontentloaded', timeout:30000 })
await p.waitForTimeout(2500)
await p.screenshot({ path:'/downloads/portfolio-v2/live-failsafe-webgl-off.png' })
const links = await p.evaluate(()=>[...document.querySelectorAll('a')].map(a=>a.textContent.trim()+' -> '+a.getAttribute('href')).slice(0,20))
console.log('links:', JSON.stringify(links).slice(0,600))
const [popup] = await Promise.all([
  ctx.waitForEvent('page', { timeout: 15000 }).catch(()=>null),
  p.getByRole('link', { name: /resume/i }).first().click({ timeout: 10000 }).catch(e=>console.log('click err', String(e).slice(0,80))),
])
const target = popup || p
await target.waitForLoadState('domcontentloaded').catch(()=>{})
const url = target.url()
const resp = await target.goto(url).catch(()=>null)
console.log('resume click ->', url, resp ? resp.headers()['content-type'] : '?')
await b.close()

import { chromium } from '@playwright/test'
const off = `(() => { const o=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){ return String(t).startsWith('webgl')?null:o.call(this,t,...a) } })()`
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const ctx = await b.newContext({ viewport:{width:1280,height:800} })
await ctx.addInitScript(off)
const p = await ctx.newPage()
const seen = []
ctx.on('response', r => { if (r.url().includes('/resume')) seen.push(r.url()+' '+(r.headers()['content-type']||'')+' '+r.status()) })
await p.goto('https://deepanshulathar.com/', { waitUntil:'domcontentloaded', timeout:30000 })
await p.waitForTimeout(2000)
await p.getByRole('link', { name: /resume/i }).first().click({ timeout: 10000 })
await p.waitForTimeout(4000)
console.log('responses:', JSON.stringify(seen))
console.log('tabs:', ctx.pages().length, ctx.pages().map(x=>x.url()))
await b.close()

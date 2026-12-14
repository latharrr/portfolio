import { chromium } from '@playwright/test'
const mode = process.argv[2]
const off = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (t, ...a) {
    if (String(t).startsWith('webgl')) return null
    return orig.call(this, t, ...a)
  }
})()`
const gpu = `(() => {
  Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})
  const ri={UNMASKED_RENDERER_WEBGL:0x9246,UNMASKED_VENDOR_WEBGL:0x9245}
  const p=WebGL2RenderingContext.prototype, ge=p.getExtension, gp=p.getParameter
  p.getExtension=function(n){return n==='WEBGL_debug_renderer_info'?ri:ge.call(this,n)}
  p.getParameter=function(x){if(x===0x9246)return 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)';if(x===0x9245)return 'Google Inc. (NVIDIA)';return gp.call(this,x)}
})()`
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-gl=angle'] })
const ctx = await b.newContext({ viewport:{width:1280,height:800}, deviceScaleFactor:1 })
if (mode === 'off') await ctx.addInitScript(off); else await ctx.addInitScript(gpu)
const p = await ctx.newPage()
await p.goto('http://localhost:4175/', { waitUntil:'domcontentloaded', timeout:25000 })
await p.waitForTimeout(3000)
const s0 = await p.evaluate(()=>({html:document.documentElement.className, boot:!!document.querySelector('.boot')}))
console.log(mode,'initial',JSON.stringify(s0))
if (mode !== 'off') {
  for (let i=0;i<25;i++){ await p.waitForTimeout(1500); const s=await p.evaluate(()=>document.querySelector('.boot-bar')?.getAttribute('aria-valuenow')??null); if(s==='100'){break} }
  await p.keyboard.press('Enter'); await p.waitForTimeout(4000)
}
const s1 = await p.evaluate(()=>({html:document.documentElement.className, boot:!!document.querySelector('.boot'), canvas:!!document.querySelector('canvas'), text:(document.body.innerText||'').replace(/\n+/g,' | ').slice(0,160)}))
console.log(mode,'after',JSON.stringify(s1))
await p.screenshot({ path:`/downloads/portfolio-v2/failsafe-${mode}.png` })
await b.close()

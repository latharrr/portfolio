import { chromium } from '@playwright/test'
const gpu = `(() => {
  Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})
  const ri={UNMASKED_RENDERER_WEBGL:0x9246,UNMASKED_VENDOR_WEBGL:0x9245}
  const p=WebGL2RenderingContext.prototype, ge=p.getExtension, gp=p.getParameter
  p.getExtension=function(n){return n==='WEBGL_debug_renderer_info'?ri:ge.call(this,n)}
  p.getParameter=function(x){if(x===0x9246)return 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)';if(x===0x9245)return 'Google Inc. (NVIDIA)';return gp.call(this,x)}
})()`
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-gl=angle'] })
const ctx = await b.newContext({ viewport:{width:1280,height:800}, deviceScaleFactor:1 })
await ctx.addInitScript(gpu)
const p = await ctx.newPage()
await p.goto('https://deepanshulathar.com/', { waitUntil:'domcontentloaded', timeout:30000 })
for (let i=0;i<28;i++){ await p.waitForTimeout(1500); const s=await p.evaluate(()=>document.querySelector('.boot-bar')?.getAttribute('aria-valuenow')??null); if(s==='100')break }
await p.keyboard.press('Enter')
await p.waitForTimeout(6000)
const st = await p.evaluate(()=>({boot:!!document.querySelector('.boot'), canvas:!!document.querySelector('canvas'), html:document.documentElement.className}))
console.log('after enter', JSON.stringify(st))
await p.screenshot({ path:'/downloads/portfolio-v2/live-webgl-on.png' })
await b.close()

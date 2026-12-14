// Placeholder media for the WORK wall + case studies: flat palette colour blocks + name (Sora 800) + mono tag, drawn in Chrome, encoded by ffmpeg.
// Writes only missing files, so real media dropped into public/media/<slug>/ is never overwritten.
// Run: PUPPETEER=<path to puppeteer-core> node tools/make-placeholders.mjs   (needs Google Chrome + ffmpeg with libsvtav1/libx264)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const { default: puppeteer } = await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER).href : 'puppeteer-core')
const src = fs.readFileSync(path.join(root, 'src/data/projects.ts'), 'utf8')
// slug, name, cats, year, device straight from the data file (no TS loader needed)
const projects = [...src.matchAll(/slug: '([^']+)', name: (['"])(.+?)\2, cats: \[([^\]]+)\], year: '([^']+)'[\s\S]*?device: '(\w+)'/g)].map(
  (m) => ({ slug: m[1], name: m[3], cats: m[4].replace(/'/g, '').split(', '), year: m[5], device: m[6] }),
)
console.assert(projects.length === 14, `expected 14 projects, parsed ${projects.length}`)
// category → [room colour, its accent] from src/styles/palette.ts
const HUE = { PRODUCT: ['#2F4BFF', '#FFD23F'], AI: ['#FF2D87', '#C6FF3D'], 'INTERNAL TOOLS': ['#FF6A2B', '#2F4BFF'], 'CLIENT WEB': ['#7A3CFF', '#FFB38A'], '3D': ['#FFD23F', '#14141A'] }
const font = (f) => fs.readFileSync(path.join(root, 'node_modules/@fontsource', f)).toString('base64')
const fonts = { sora: font('sora/files/sora-latin-800-normal.woff2'), mono: font('ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2') }

const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
const pg = await b.newPage()
await pg.evaluate(async (fonts) => {
  for (const [fam, data] of [['Sora', fonts.sora], ['Plex', fonts.mono]]) {
    const f = new FontFace(fam, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))
    document.fonts.add(await f.load())
  }
  // one frame at loop phase t (0..1): Paper ground, two big flat blocks (room colour + accent) drifting once per loop
  window.frame = (p, w, h, t, label, named) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')
    const s = Math.min(w, h) / 800, TAU = Math.PI * 2, R = Math.max(w, h)
    g.fillStyle = '#F7F5F0'
    g.fillRect(0, 0, w, h)
    g.fillStyle = p.room // big disc bleeding off the top right, clear of the name
    g.beginPath(), g.arc(w * (0.8 + 0.03 * Math.cos(TAU * t)), h * (0.2 + 0.03 * Math.sin(TAU * t)), 0.4 * R, 0, TAU), g.fill()
    g.fillStyle = p.accent // accent slab, rotating slightly
    g.save(), g.translate(w * 0.25, h * 0.5), g.rotate(-0.18 + 0.06 * Math.sin(TAU * t))
    g.fillRect(-0.2 * R, -0.07 * R, 0.4 * R, 0.14 * R), g.restore()
    const pad = 56 * s
    g.fillStyle = '#14141A'
    g.font = `500 ${22 * s}px Plex`
    g.textBaseline = 'top'
    g.fillText(`${p.num} — ${p.cats.join(' · ')} / ${p.year}`, pad, pad)
    g.textAlign = 'right'
    g.fillText(label, w - pad, pad)
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    if (!named) return c.toDataURL('image/png') // wall poster/loop: the wall draws its own caption (three/Wall.tsx)
    g.fillStyle = '#14141A'
    let size = 132 * s
    g.font = `800 ${size}px Sora`
    while (g.measureText(p.name).width > w - 2 * pad) g.font = `800 ${(size *= 0.92)}px Sora`
    g.fillText(p.name, pad, h - pad)
    return c.toDataURL('image/png')
  }
}, fonts)

const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'ph-'))
const png = async (p, w, h, t, label, file, named = false) => {
  const url = await pg.evaluate((p, w, h, t, label, named) => window.frame(p, w, h, t, label, named), p, w, h, t, label, named)
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'))
}
const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a])
const avif = (inp, out) => ff('-i', inp, '-c:v', 'libsvtav1', '-crf', '38', '-pix_fmt', 'yuv420p', '-frames:v', '1', out)
const made = []
for (const [i, pr] of projects.entries()) {
  const p = { ...pr, room: HUE[pr.cats[0]][0], accent: HUE[pr.cats[0]][1], num: `05.${String(i + 1).padStart(2, '0')}` }
  const dir = path.join(root, 'public/media', p.slug)
  fs.mkdirSync(dir, { recursive: true })
  const want = (f) => !fs.existsSync(path.join(dir, f)) && made.push(`${p.slug}/${f}`)
  if (want('poster.avif')) await png(p, 1280, 800, 0, 'PLACEHOLDER', `${tmp}/p.png`), avif(`${tmp}/p.png`, path.join(dir, 'poster.avif'))
  for (const n of ['01', '02', '03']) {
    if (!want(`${n}.avif`)) continue
    // phone projects get portrait shots for the phone frame
    const [w, h] = p.device === 'phone' ? [720, 1560] : [1280, 800]
    await png(p, w, h, +n / 3, `SHOT ${n}`, `${tmp}/s.png`, true)
    avif(`${tmp}/s.png`, path.join(dir, `${n}.avif`))
  }
  if (want('loop.mp4')) {
    const N = 120 // 5 s at 24 fps; t wraps at 1 so the loop is seamless
    for (let f = 0; f < N; f++) await png(p, 1280, 800, f / N, 'PLACEHOLDER', `${tmp}/f${String(f).padStart(3, '0')}.png`)
    ff('-framerate', '24', '-i', `${tmp}/f%03d.png`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', path.join(dir, 'loop.mp4'))
  }
  console.log(p.slug)
}
await b.close()
fs.rmSync(tmp, { recursive: true })
fs.writeFileSync(path.join(root, 'review/step7/placeholders-made.json'), JSON.stringify(made, null, 1))
console.log(`made ${made.length} placeholder files`)

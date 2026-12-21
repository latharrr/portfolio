import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ROLE } from './src/data/content.ts'
import { SHIPPED_COUNT, catLine, complete, filled } from './src/data/projects.ts'

const SITE = 'https://deepanshulathar.com'
// Pages carried over unchanged from the previous site (public/); /about, /work, /contact and the old /proofmart, /gapl, /lputv pages now redirect into the new site
const KEPT = ['/expertise', '/sidequests', '/labs', '/labs/whatsapp-receptionist', '/labs/privacy', '/privacy', '/support']
// index.html is static, so the numbers it quotes come from the data modules here
const facts: Plugin = {
  name: 'facts',
  transformIndexHtml: (html) => html.replaceAll('%SHIPPED%', String(SHIPPED_COUNT)).replaceAll('%ROLE%', ROLE),
}

// sitemap.xml at build: / plus one route per complete case study, so a project that turns complete is listed on the next build
const sitemap: Plugin = {
  name: 'sitemap',
  apply: 'build',
  generateBundle() {
    const urls = ['/', ...complete.map((p) => `/work/${p.slug}`), ...KEPT].map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` })
  },
}

// dist/work/<slug>/index.html: the app shell with that project's title, description and share card, so a shared
// /work/<slug> link previews the project (Vercel serves files before rewrites; unknown /work/* falls to 404.html)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const prerender: Plugin = {
  name: 'prerender-work',
  apply: 'build',
  closeBundle() {
    const shell = readFileSync('dist/index.html', 'utf8')
    for (const p of complete) {
      // same strings meta.ts sets once the case opens
      const title = esc(`${p.name} — Deepanshu Lathar`), desc = esc(filled(p.built) || `${p.name}: ${catLine(p)}.`), url = `${SITE}/work/${p.slug}`
      const img = existsSync(`public/media/${p.slug}/og.jpg`) ? `${SITE}/media/${p.slug}/og.jpg` : `${SITE}/og.jpg`
      const html = shell
        .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
        .replace(/(name="description" content=")[^"]*/, `$1${desc}`)
        .replace(/(rel="canonical" href=")[^"]*/, `$1${url}`)
        .replace(/(property="og:url" content=")[^"]*/, `$1${url}`)
        .replace(/(property="og:title" content=")[^"]*/, `$1${title}`)
        .replace(/(property="og:description" content=")[^"]*/, `$1${desc}`)
        .replace(/(property="og:image" content=")[^"]*/, `$1${img}`)
        .replace(/(name="twitter:image" content=")[^"]*/, `$1${img}`)
      mkdirSync(`dist/work/${p.slug}`, { recursive: true })
      writeFileSync(`dist/work/${p.slug}/index.html`, html)
    }
  },
}

// three (680 kB) and the scene chunk (712 kB) are lazy and load behind the boot bar; splitting them further adds requests, not speed
// assetsDir 'build': public/assets holds the old pages' images, which must not get the year-long immutable cache
export default defineConfig({ plugins: [react(), facts, sitemap, prerender], build: { chunkSizeWarningLimit: 800, assetsDir: 'build' } })

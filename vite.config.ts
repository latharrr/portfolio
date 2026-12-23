import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { PITCH, ROLE } from './src/data/content.ts'
import { complete } from './src/data/projects.ts'
import { esc, homeHtml, jsonLd, llms, sitemap, toCase } from './src/prerender.ts'

// index.html is static, so the facts it quotes come from the data modules here. Dev serves /work/<slug> the page the build writes.
const facts: Plugin = {
  name: 'facts',
  transformIndexHtml(html, { originalUrl }) {
    const home = html.replaceAll('%PITCH%', esc(PITCH)).replaceAll('%ROLE%', ROLE).replace('%LD%', () => jsonLd()).replace('%STATIC%', () => homeHtml)
    const p = complete.find((x) => originalUrl?.split('?')[0] === `/work/${x.slug}`)
    return p ? toCase(home, p) : home
  },
}

// Built from the project data, so a project that turns complete is listed on the next build
const lists: Plugin = {
  name: 'lists',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
    this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llms })
  },
}

// dist/work/<slug>/index.html: the app shell with that project's page, title, description and share card, so the link works for
// crawlers and previews (Vercel serves files before rewrites; unknown /work/* falls to 404.html)
const prerender: Plugin = {
  name: 'prerender-work',
  apply: 'build',
  closeBundle() {
    const shell = readFileSync('dist/index.html', 'utf8')
    for (const p of complete) {
      mkdirSync(`dist/work/${p.slug}`, { recursive: true })
      writeFileSync(`dist/work/${p.slug}/index.html`, toCase(shell, p))
    }
  },
}

// three (680 kB) and the scene chunk (712 kB) are lazy and load behind the boot bar; splitting them further adds requests, not speed
// assetsDir 'build': public/assets holds the old pages' images, which must not get the year-long immutable cache
export default defineConfig({ plugins: [react(), facts, lists, prerender], build: { chunkSizeWarningLimit: 800, assetsDir: 'build' } })

import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { complete } from './src/data/projects.ts'

const SITE = 'https://deepanshulathar.com'
// Pages carried over unchanged from the previous site (public/); /about, /work, /contact and the old /proofmart, /gapl, /lputv pages now redirect into the new site
const KEPT = ['/expertise', '/sidequests', '/labs', '/labs/whatsapp-receptionist', '/labs/privacy', '/privacy', '/support']
// sitemap.xml at build: / plus one route per complete case study, so a project that turns complete is listed on the next build
const sitemap: Plugin = {
  name: 'sitemap',
  apply: 'build',
  generateBundle() {
    const urls = ['/', ...complete.map((p) => `/work/${p.slug}`), ...KEPT].map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` })
  },
}

// three (680 kB) and the scene chunk (712 kB) are lazy and load behind the boot bar; splitting them further adds requests, not speed
// assetsDir 'build': public/assets holds the old pages' images, which must not get the year-long immutable cache
export default defineConfig({ plugins: [react(), sitemap], build: { chunkSizeWarningLimit: 800, assetsDir: 'build' } })

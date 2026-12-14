// prebuild: refuse a production build while the contact EMAIL in src/data/content.ts is a placeholder.
import fs from 'node:fs'
const m = fs.readFileSync(new URL('../src/data/content.ts', import.meta.url), 'utf8').match(/export const EMAIL = '([^']*)'/)
if (!m || /TODO/.test(m[1]) || !/^[^@\s]+@[^@\s]+\.\w+$/.test(m[1])) {
  console.error(`prebuild: EMAIL in src/data/content.ts is a placeholder (${m?.[1] ?? 'missing'}); set the real address first.`)
  process.exit(1)
}

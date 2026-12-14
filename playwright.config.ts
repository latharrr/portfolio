import { defineConfig } from '@playwright/test'

// System Chrome (no browser download); Metal ANGLE so headless gets real WebGL2 and the 3D loader path runs.
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', launchOptions: { args: ['--use-angle=metal', '--enable-gpu'] } },
  // *.prod.spec.ts run against the production build (npm run build first) on vite preview; the rest against dev
  projects: [
    { name: 'dev', testIgnore: /\.prod\.spec/ },
    { name: 'prod', testMatch: /\.prod\.spec/, use: { baseURL: 'http://localhost:4173' } },
  ],
  webServer: [
    { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true },
    { command: 'npx vite preview --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173', reuseExistingServer: true },
  ],
})

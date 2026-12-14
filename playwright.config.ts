import { defineConfig } from '@playwright/test'

// System Chrome (no browser download); Metal ANGLE so headless gets real WebGL2 and the 3D loader path runs.
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', launchOptions: { args: ['--use-angle=metal', '--enable-gpu'] } },
  webServer: { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true },
})

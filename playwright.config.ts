import { defineConfig } from '@playwright/test'
const production = process.env.TEST_PRODUCTION === '1'
const baseURL = `http://127.0.0.1:${production ? 5174 : 5173}`
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  expect: { timeout: 15000 },
  use: {
    baseURL,
    headless: true,
    actionTimeout: 20000,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: production
      ? 'npm run preview -- --host 127.0.0.1 --port 5174'
      : 'npm run dev -- --host 127.0.0.1',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
})

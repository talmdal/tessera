// e2e/playwright.config.ts — end-to-end tests that drive the built desktop app. Build first: `npm run build`.
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  outputDir: '../artifacts/e2e/results',
  // Each test launches its own Electron app with its own profile, but they share the display; one at a time
  // keeps windows and focus from interfering.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI
    ? [['github'], ['html', { outputFolder: '../artifacts/e2e/report', open: 'never' }]]
    : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  }
})

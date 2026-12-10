import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

// Test-only ports and database, so a test run can sit beside `npm run dev` and never touches its data (AMB-37).
const API_PORT = 8100
const WEB_PORT = 5174
const root = fileURLToPath(new URL('..', import.meta.url))
const testDatabase = `sqlite:///${root.replaceAll('\\', '/')}data/e2e.db`

// `npm test` sets this to the folder for the run's reports. Run on its own, `npm run e2e` keeps its
// output in test-results/ and only photographs failures.
const reportDir = process.env.TEST_REPORT_DIR

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  // One worker: the specs share one freshly reset database.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: reportDir
    ? [
        ['list'],
        ['html', { outputFolder: `${reportDir}/playwright-html`, open: 'never' }],
        ['junit', { outputFile: `${reportDir}/playwright.xml` }],
        ['json', { outputFile: `${reportDir}/playwright.json` }],
      ]
    : [['list']],
  outputDir: reportDir ? `${reportDir}/playwright-artifacts` : '../test-results',
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    // The installed Google Chrome, not a downloaded browser.
    channel: 'chrome',
    trace: 'retain-on-failure',
    // In a recorded run every test leaves a picture of where it ended.
    screenshot: reportDir ? 'on' : 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    {
      // Reset the test database first, then start the backend on it.
      command: `node e2e/reset-test-db.mjs && uv run uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port ${API_PORT}`,
      cwd: root,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      // RUN5: local sign-in with the made-up teammates (AU6), and never Supabase, whatever the shell holds.
      env: {
        DATABASE_URL: testDatabase,
        AUTH_MODE: 'local',
        SUPABASE_URL: '',
        SUPABASE_PUBLISHABLE_KEY: '',
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev --workspace frontend',
      cwd: root,
      url: `http://127.0.0.1:${WEB_PORT}`,
      env: { API_PORT: String(API_PORT), WEB_PORT: String(WEB_PORT) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})

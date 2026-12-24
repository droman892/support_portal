import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['html', { open: 'never' }], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'chromium', testIgnore: 'live/**', use: { ...devices['Desktop Chrome'] } },
    // Needs a running ticket_service (see README.md).
    { name: 'live', testMatch: 'live/**', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run start',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});

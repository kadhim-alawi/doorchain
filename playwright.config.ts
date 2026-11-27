import { defineConfig } from '@playwright/test';

// Uses the Chrome already installed on the machine (no browser download). Both servers need .env.local.
//  - "dev":     flow tests against the dev server
//  - "preview": the offline app-shell test against the production build, where the service worker exists
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  reporter: 'list',
  use: { channel: 'chrome', headless: true },
  projects: [
    { name: 'dev', testIgnore: /shell\.spec\.ts/, use: { baseURL: 'http://localhost:5173' } },
    { name: 'preview', testMatch: /shell\.spec\.ts/, use: { baseURL: 'http://localhost:4173' } },
  ],
  webServer: [
    { command: 'npm run dev -- --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 180_000 },
  ],
});

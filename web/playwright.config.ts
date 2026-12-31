import { defineConfig } from '@playwright/test';

// CHROME_BIN opcional: aponta para um Chromium já instalado quando o download do Playwright não está disponível.
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4731/demos/team-dashboard/',
    launchOptions: process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  },
  webServer: { command: 'node e2e/serve.mjs', url: 'http://127.0.0.1:4731/demos/team-dashboard/', reuseExistingServer: true, cwd: '.' },
});

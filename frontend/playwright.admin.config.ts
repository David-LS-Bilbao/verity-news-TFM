import { defineConfig, devices } from '@playwright/test';

// Runs only against a local production build; no Firebase/IA/DB services required.
export default defineConfig({
  testDir: './tests/e2e', testMatch: 'admin-access.spec.ts',
  fullyParallel: false, workers: 1, retries: 0, reporter: 'list',
  outputDir: '../tmp/phase2/playwright',
  use: { baseURL: 'http://127.0.0.1:3101', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -p 3101 --hostname 127.0.0.1',
    url: 'http://127.0.0.1:3101', reuseExistingServer: false, timeout: 30000,
    env: { NEXT_TELEMETRY_DISABLED: '1', AI_USAGE_VERITY_API_URL: 'http://127.0.0.1:1',
      AI_USAGE_MBA_API_URL: 'http://127.0.0.1:1', AI_USAGE_DEV_BYPASS_AUTH: 'true' },
  },
});

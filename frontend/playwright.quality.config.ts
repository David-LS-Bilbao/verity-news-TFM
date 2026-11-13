import { defineConfig, devices } from '@playwright/test';

// Secret-free production-build smoke. No backend, DB or real identity/provider service.
export default defineConfig({
  testDir: './tests/e2e', testMatch: ['smoke.spec.ts', 'admin-access.spec.ts'],
  fullyParallel: false, workers: 1, retries: 0, reporter: 'list',
  outputDir: '../tmp/d5/quality-browser',
  use: { baseURL: 'http://127.0.0.1:3106', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -p 3106 --hostname 127.0.0.1',
    url: 'http://127.0.0.1:3106', reuseExistingServer: false, timeout: 30000,
    env: { NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', AI_USAGE_VERITY_API_URL: 'http://127.0.0.1:1', AI_USAGE_MBA_API_URL: 'http://127.0.0.1:1', AI_USAGE_DEV_BYPASS_AUTH: 'true' },
  },
});

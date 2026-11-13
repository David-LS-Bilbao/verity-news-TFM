import { defineConfig, devices } from '@playwright/test';
// Real browser -> Next proxy -> isolated MBA -> disposable PostgreSQL.
// The parent harness owns MBA and DB lifecycle; only Next is started here.
export default defineConfig({
 testDir: './tests/e2e', testMatch: 'media-atlas.integration.spec.ts',
 fullyParallel: false, workers: 1, retries: 0, reporter: 'list',
 outputDir: '../tmp/phase4-integrated/playwright',
 use: { baseURL: 'http://127.0.0.1:3144', ...devices['Desktop Chrome'] },
 webServer: {
  command: 'node node_modules/next/dist/bin/next start -p 3144 --hostname 127.0.0.1',
  url: 'http://127.0.0.1:3144', reuseExistingServer: false, timeout: 30000,
  env: { NEXT_TELEMETRY_DISABLED: '1', MBA_API_BASE_URL: 'http://127.0.0.1:3142/api',
   AI_USAGE_VERITY_API_URL: 'http://127.0.0.1:1', AI_USAGE_MBA_API_URL: 'http://127.0.0.1:1' },
 },
});

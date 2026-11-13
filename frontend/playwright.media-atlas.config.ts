import { defineConfig, devices } from '@playwright/test';

// Isolated local production build, browser API fixtures, no MBA/DB/Firebase/AI services.
export default defineConfig({
  testDir: './tests/e2e', testMatch: 'media-atlas.spec.ts', workers: 1,
  fullyParallel: false, retries: 0, reporter: 'list',
  outputDir: '../tmp/phase4/playwright',
  use: { baseURL: 'http://127.0.0.1:3104', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -p 3104 --hostname 127.0.0.1',
    url: 'http://127.0.0.1:3104', reuseExistingServer: false, timeout: 30000,
    env: { NEXT_TELEMETRY_DISABLED: '1', MBA_API_BASE_URL: 'http://127.0.0.1:1/api', AI_USAGE_VERITY_API_URL: 'http://127.0.0.1:1', AI_USAGE_MBA_API_URL: 'http://127.0.0.1:1' },
  },
});

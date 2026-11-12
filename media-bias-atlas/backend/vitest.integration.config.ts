import { defineConfig } from 'vitest/config';
import guard from '../../tests/harness/database-guard.cjs';

// Fail at config evaluation, before any test or Prisma client can be imported.
const databaseUrl = guard.requireIntegrationDatabase({ module: 'mba', env: process.env });

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/integration/**/*.{spec,test}.ts'],
    setupFiles: ['./tests/integration/setup.ts'],
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      VITEST: 'true',
      BIAS_AI_PROVIDER: 'disabled',
      BIAS_AI_API_KEY: '',
      BIAS_AI_BASE_URL: '',
      OPENAI_API_KEY: '',
      SENTRY_DSN: '',
      DATABASE_URL: databaseUrl,
      MBA_TEST_DATABASE_URL: databaseUrl,
      INTEGRATION_DATABASE_DISPOSABLE: '1',
      GEMINI_API_KEY: 'test-api-key-for-integration-tests',
      JINA_API_KEY: 'test-jina-api-key-for-integration-tests',
    },
  },
});

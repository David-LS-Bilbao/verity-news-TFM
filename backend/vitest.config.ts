import { defineConfig, configDefaults } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    exclude: [...configDefaults.exclude, 'tests/integration/**'],
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    env: {
      // Unitarias: configuración inerte, sin reutilizar DB de desarrollo.
      GEMINI_API_KEY: 'test-api-key-for-integration-tests',
      JINA_API_KEY: 'test-jina-api-key-for-integration-tests',
      DATABASE_URL: 'postgresql://unit_only:unit_only@127.0.0.1:1/verity_news_unit_test?connect_timeout=1',
      CHROMA_URL: 'http://localhost:8000',
      NODE_ENV: 'test',
      VITEST: 'true', // Flag para detectar entorno de test
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/**/*.test.ts',
        'src/index.ts',
        'src/infrastructure/config/**',
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
